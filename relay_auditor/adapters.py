"""Native text-only wire adapters. No tools execute; reasoning text is discarded."""
from contextlib import contextmanager
from io import BytesIO
import json
import time
from http.client import IncompleteRead
from urllib.error import HTTPError,URLError
from urllib.parse import quote
from urllib.request import Request

from .models import model_choices
from .model_evidence import merge_model_report
from .transport import Completion,EndpointError,MAX_RESPONSE,_usage


def headers(target):
    value={'Content-Type':'application/json','Accept':'application/json, text/event-stream','User-Agent':'RelayAuditor/experimental'}
    if target.protocol.wire_api=='anthropic':
        value.update({'x-api-key':target.api_key,'anthropic-version':'2023-06-01'})
    else: value['x-goog-api-key']=target.api_key
    return value


@contextmanager
def _open_response(request, opener, timeout, *, official_generation=False):
    try:
        with opener(request,timeout=timeout) as response:
            yield response
    except HTTPError as error:
        status=error.code; error.close()
        if official_generation and status == 404:
            raise EndpointError('reference_model_unavailable') from None
        raise EndpointError('authentication_failed' if status in (401,403) else 'rate_limited' if status==429 else
                            'unsupported_parameters' if status in (400,422) else 'http_error') from None
    except EndpointError: raise
    except (IncompleteRead,TimeoutError,OSError,URLError): raise EndpointError('network_error') from None
    except UnicodeError: raise EndpointError('invalid_response') from None


def _read_body(response, limit=MAX_RESPONSE):
    raw = response.read(limit + 1)
    if len(raw) > limit:
        raise EndpointError('response_too_large')
    return raw


def _gemini_stop(event):
    if event.get('promptFeedback', {}).get('blockReason') not in (None, '', 'BLOCK_REASON_UNSPECIFIED'):
        return 'PROMPT_BLOCKED'
    candidates = event.get('candidates', [])
    finish = candidates[0].get('finishReason') if candidates else None
    return finish if finish != 'FINISH_REASON_UNSPECIFIED' else None


def _read_events(response, anthropic):
    events = []
    remaining = MAX_RESPONSE
    try:
        while line := response.readline(remaining + 1):
            remaining -= len(line)
            if remaining < 0:
                raise EndpointError('response_too_large')
            if not events and line.lstrip().startswith(b'{'):
                # Some compatible relays label a normal JSON reply as SSE.
                return [json.loads((line + _read_body(response, remaining)).decode('utf-8'))], False
            if not line.startswith(b'data:'):
                continue
            data = line[5:].strip()
            if data == b'[DONE]':
                break
            if not data:
                continue
            try:
                event = json.loads(data.decode('utf-8'))
            except (ValueError, UnicodeError):
                if not line.endswith(b'\n'):
                    break  # The connection ended inside this event.
                raise
            events.append(event)
            if not isinstance(event, dict) or 'error' in event:
                break
            if (anthropic and event.get('type') == 'message_stop') or (not anthropic and _gemini_stop(event)):
                break
    except (IncompleteRead, OSError):
        pass  # The caller requires a provider-specific terminal event.
    return events, True


def list_models(target,opener):
    request = Request(target.base_url.rstrip('/')+'/models',headers=headers(target),method='GET')
    try:
        with _open_response(request, opener, 15) as response:
            body = json.loads(_read_body(response).decode('utf-8'))
        if target.protocol.wire_api=='anthropic':
            if not isinstance(body.get('data'),list): raise ValueError()
            return model_choices(body['data'])
        rows=body.get('models')
        if not isinstance(rows,list): raise ValueError()
        return model_choices([{'id':r.get('name','').removeprefix('models/')} for r in rows if isinstance(r,dict)
                              and 'generateContent' in r.get('supportedGenerationMethods',['generateContent'])])
    except (ValueError,TypeError,AttributeError): raise EndpointError('invalid_response') from None


def _anthropic_report(report, message, usage, parts):
    report = merge_model_report(report, model=message.get('model'), tier=usage.get('speed'))
    for part in parts:
        if isinstance(part, dict) and part.get('type') == 'fallback':
            destination = part.get('to')
            report = merge_model_report(report, model=destination.get('model') if isinstance(destination, dict) else None,
                                        fallback=True)
    iterations = usage.get('iterations')
    if isinstance(iterations, list):
        for attempt in iterations:
            if isinstance(attempt, dict) and attempt.get('type') == 'fallback_message':
                report = merge_model_report(report, model=attempt.get('model'), tier=attempt.get('speed'), fallback=True)
    return report


def complete(target,case,opener):
    protocol=target.protocol; effort=protocol.reasoning_effort; anthropic=protocol.wire_api=='anthropic'
    if anthropic:
        body={'model':target.model,'max_tokens':protocol.max_output_tokens,'stream':protocol.stream,'messages':[case.payload()]}
        from .model_capabilities import anthropic_thinking_options
        try:
            body.update(anthropic_thinking_options(target.model, effort))
        except ValueError:
            raise EndpointError('unsupported_parameters') from None
        route='/messages'
        if protocol.temperature is not None: body['temperature']=protocol.temperature
    else:
        config={'maxOutputTokens':protocol.max_output_tokens}
        from .model_capabilities import gemini_thinking_options
        try:
            config.update(gemini_thinking_options(target.model, effort))
        except ValueError:
            raise EndpointError('unsupported_parameters') from None
        if protocol.temperature is not None: config['temperature']=protocol.temperature
        body={'contents':[{'role':'user','parts':[{'text':case.prompt}]}],'generationConfig':config}
        route='/models/'+quote(target.model.removeprefix('models/'),safe='')+(':'+('streamGenerateContent?alt=sse' if protocol.stream else 'generateContent'))
    started=time.monotonic()
    request = Request(target.base_url.rstrip('/')+route,data=json.dumps(body).encode(),headers=headers(target),method='POST')
    try:
        with _open_response(request, opener, 90, official_generation=bool(target.official_preset)) as response:
            if 'text/event-stream' in response.headers.get('Content-Type', '').lower():
                events, stream = _read_events(response, anthropic)
            else:
                raw = _read_body(response)
                if raw.lstrip().startswith((b'data:', b'event:')):
                    events, stream = _read_events(BytesIO(raw), anthropic)
                else:
                    events, stream = [json.loads(raw.decode('utf-8'))], False
        chunks=[]; raw_usage={}; terminal=False; intact=True; issue=None; report=None
        anthropic_stop_reason = None
        for event in events:
            if not isinstance(event,dict) or 'error' in event: raise EndpointError('remote_error')
            if anthropic:
                kind=event.get('type')
                message=event.get('message',{}) if kind=='message_start' else event
                event_usage = message.get('usage') or {}
                raw_usage.update(event_usage)
                parts = message.get('content', [])
                for part in parts:
                    if part.get('type')=='text': chunks.append(part.get('text',''))
                if kind == 'content_block_start':
                    parts = [event.get('content_block')]
                report = _anthropic_report(report, message, event_usage, parts)
                if kind=='content_block_delta' and event.get('delta',{}).get('type')=='text_delta': chunks.append(event['delta'].get('text',''))
                stop=event.get('delta',{}).get('stop_reason') or event.get('stop_reason')
                anthropic_stop_reason = stop or anthropic_stop_reason
                if stop and stop not in ('end_turn','stop_sequence'):
                    intact=False
                    issue = {'max_tokens': 'output_limit', 'refusal': 'response_refused'}.get(stop, 'incomplete_output')
                terminal=bool(anthropic_stop_reason and (kind=='message_stop' or not stream))
            else:
                event_usage = event.get('usageMetadata') or {}
                raw_usage.update(event_usage)
                report = merge_model_report(report, model=event.get('modelVersion'), tier=event_usage.get('serviceTier'))
                rows=event.get('candidates',[])
                for row in rows[:1]:
                    for part in row.get('content',{}).get('parts',[]):
                        if not part.get('thought') and isinstance(part.get('text'),str): chunks.append(part['text'])
                finish = _gemini_stop(event)
                terminal = terminal or bool(finish)
                if finish and finish != 'STOP':
                    intact = False
                    issue = {'MAX_TOKENS': 'output_limit', 'CONTINUATION': 'output_limit',
                             'MALFORMED_FUNCTION_CALL': 'malformed_tool_call', 'UNEXPECTED_TOOL_CALL': 'malformed_tool_call',
                             'SAFETY': 'response_filtered', 'RECITATION': 'response_filtered',
                             'BLOCKLIST': 'response_filtered', 'PROHIBITED_CONTENT': 'response_filtered',
                             'SPII': 'response_filtered', 'PROMPT_BLOCKED': 'response_filtered'}.get(finish, 'incomplete_output')
        usage=None
        if anthropic and all(type(raw_usage.get(k)) is int for k in ('input_tokens','output_tokens')):
            cached=raw_usage.get('cache_read_input_tokens',0); created=raw_usage.get('cache_creation_input_tokens',0)
            if type(cached) is int and type(created) is int and min(cached,created)>=0:
                usage=_usage({'input_tokens':raw_usage['input_tokens']+cached+created,'output_tokens':raw_usage['output_tokens'],
                              'input_tokens_details':{'cached_tokens':cached}})
        elif not anthropic and all(type(raw_usage.get(k)) is int for k in ('promptTokenCount','candidatesTokenCount')):
            reasoning=raw_usage.get('thoughtsTokenCount',0)
            if type(reasoning) is int and reasoning>=0:
                usage=_usage({'input_tokens':raw_usage['promptTokenCount'],'output_tokens':raw_usage['candidatesTokenCount']+reasoning,
                              'input_tokens_details':{'cached_tokens':raw_usage.get('cachedContentTokenCount',0)},
                              'output_tokens_details':{'reasoning_tokens':reasoning}})
        answer = ''.join(chunks)
        if report and report.fallback:
            # The top-level counts cover only the serving attempt. Billing may
            # include earlier attempts, so retain the local usage reservation.
            usage = None
            intact = False
            if terminal and not issue:
                issue = 'service_fallback'
        if not terminal:
            issue = issue or ('stream_interrupted' if stream else 'incomplete_output')
        elif not answer.strip():
            issue = issue or 'empty_answer'
        if issue in ('response_refused', 'response_filtered', 'malformed_tool_call') or (report and report.fallback):
            answer = ''
        return Completion(answer,usage,time.monotonic()-started,intact and terminal,issue,report)
    except EndpointError: raise
    except (ValueError,TypeError,AttributeError,KeyError): raise EndpointError('invalid_response') from None
