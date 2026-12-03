"""Own the desktop update check independently of detection and credential state."""
import json
import threading
import uuid

from .desktop_updates import latest_release, release_page
from .runtime import open_desktop_item
from .storage import checked_path


class DesktopUpdates:
    def __init__(self, directory, current_version, *, fetch=latest_release, open_browser=open_desktop_item):
        self.path = checked_path(directory / 'desktop-updates.json')
        self.current_version = current_version
        self.fetch = fetch
        self.open_browser = open_browser
        self.lock = threading.RLock()
        self.worker = None
        self.closed = False
        self.automatic = self._load_preference()
        self.status = 'idle' if current_version else 'unavailable'
        self.release = None

    def _load_preference(self):
        try:
            with self.path.open('rb') as stream:
                raw = stream.read(129)
            if len(raw) > 128:
                return False
            return json.loads(raw).get('automatic') is True
        except FileNotFoundError:
            return True
        except (OSError, ValueError, AttributeError):
            return False

    def _save_preference(self, automatic):
        temporary = checked_path(self.path.with_name('desktop-updates-' + uuid.uuid4().hex + '.tmp'))
        try:
            with temporary.open('x', encoding='utf-8') as stream:
                json.dump({'automatic': automatic}, stream)
            temporary.replace(checked_path(self.path))
        except (OSError, ValueError):
            raise ValueError('update_settings_unavailable') from None
        finally:
            temporary.unlink(missing_ok=True)
        self.automatic = automatic

    def snapshot(self):
        with self.lock:
            return {'automatic': self.automatic, 'status': self.status, 'release': self.release,
                    'current_version': self.current_version}

    def start(self):
        with self.lock:
            if self.automatic:
                self._check()

    def _check(self):
        if not self.current_version or self.status == 'checking':
            return
        self.status = 'checking'
        self.release = None
        self.worker = threading.Thread(target=self._worker, daemon=True, name='lens-release-check')
        self.worker.start()

    def _worker(self):
        release = None
        try:
            release = self.fetch(self.current_version)
            status = 'available' if release else 'current'
        except (OSError, ValueError):
            status = 'unavailable'
        with self.lock:
            if not self.closed:
                self.release, self.status = release, status

    def dispatch(self, body):
        action = body.get('action')
        with self.lock:
            if self.closed:
                raise ValueError('update_unavailable')
            if action == 'settings' and set(body) == {'action', 'automatic'} and type(body['automatic']) is bool:
                self._save_preference(body['automatic'])
                if self.automatic:
                    self._check()
            elif action == 'check' and set(body) == {'action'}:
                self._check()
            elif action == 'download' and set(body) == {'action', 'version'}:
                if not self.release or body['version'] != self.release['version']:
                    raise ValueError('update_release_unavailable')
                try:
                    self.open_browser(release_page(self.release['version']))
                except OSError:
                    raise ValueError('update_browser_unavailable') from None
            else:
                raise ValueError('invalid_update_action')
            return {'ok': True, 'desktop_updates': self.snapshot()}

    def close(self):
        with self.lock:
            self.closed = True
