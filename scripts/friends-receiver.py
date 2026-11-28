#!/usr/bin/python3
"""Publish a bounded archive of static Roundtable friends assets."""
import fcntl
from html.parser import HTMLParser
from io import BytesIO
import os
from pathlib import Path
import re
import sys
import tarfile
import tempfile
from urllib.request import Request, urlopen

SITE = Path('/var/www/roundtable')
STATE = Path('/var/lib/roundtable-ci/release-state')
HOST = '124.220.176.104'
MAX_ARCHIVE = 16 * 1024 * 1024
ASSET = re.compile(r'assets/[a-zA-Z0-9][a-zA-Z0-9._-]{0,160}')


class EntryAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attributes):
        for key, value in attributes:
            if value and (tag, key) in (('script', 'src'), ('link', 'href')):
                path = value.removeprefix('/')
                if ASSET.fullmatch(path):
                    self.paths.add(path)


def read_archive(stream):
    data = stream.read(MAX_ARCHIVE + 1)
    if len(data) > MAX_ARCHIVE:
        raise ValueError('Friends archive exceeds the size limit')
    files = {}
    with tarfile.open(fileobj=BytesIO(data), mode='r:') as archive:
        for member in archive:
            if member.name == 'assets' and member.isdir():
                continue
            if (not member.isfile() or member.name in files or len(files) >= 256
                    or not (member.name == 'index.html' or ASSET.fullmatch(member.name))):
                raise ValueError('Unexpected archive entry')
            files[member.name] = archive.extractfile(member).read()
    page = EntryAssets()
    page.feed(files.get('index.html', b'').decode('utf-8'))
    if not page.paths or not page.paths.issubset(files) or not any(p.endswith('.js') for p in page.paths):
        raise ValueError('HTML entry or linked assets are missing')
    if any(b'/api/local-codex' in content for content in files.values()):
        raise ValueError('Friends archive references the local Codex endpoint')
    return files


def atomic_write(target, content):
    with tempfile.NamedTemporaryFile(dir=target.parent, prefix='.roundtable-', delete=False) as pending:
        temp = Path(pending.name)
        try:
            pending.write(content)
            pending.flush()
            temp.chmod(0o644 if target.is_relative_to(SITE) else 0o600)
            temp.replace(target)
        finally:
            temp.unlink(missing_ok=True)


def verify_http(route, expected):
    request = Request('http://127.0.0.1/' + route, headers={'Host': HOST})
    with urlopen(request, timeout=8) as response:
        if response.read(len(expected) + 1) != expected:
            raise ValueError('Nginx response differs from the staged file')


def switch_entry(entry, assets=None):
    index = SITE / 'index.html'
    previous_path = STATE / 'previous.html'
    previous = index.read_bytes()
    for name, content in (assets or {}).items():
        path = SITE / name
        if path.exists():
            if path.read_bytes() != content:
                raise ValueError('An existing immutable asset has different content')
        else:
            atomic_write(path, content)
    atomic_write(index, entry)
    try:
        verify_http('', entry)
        for name, content in (assets or {}).items():
            verify_http(name, content)
        atomic_write(previous_path, previous)
    except Exception:
        atomic_write(index, previous)
        raise


def main():
    if len(sys.argv) == 2:
        action = sys.argv[1]
    else:
        action = os.environ.get('SSH_ORIGINAL_COMMAND', '')
        if action not in ('check', 'publish'):
            raise ValueError('This key only accepts friends release commands')

    if action == 'check':
        read_archive(sys.stdin.buffer)
        verify_http('', (SITE / 'index.html').read_bytes())
        if not all(os.access(d, os.W_OK) for d in (SITE, SITE / 'assets', STATE)):
            raise ValueError('Friends deployment directories are not writable')
        print('Friends artifact and Nginx verified. Live entry was not changed.')
        return

    if action not in ('publish', 'rollback'):
        raise ValueError('Unknown release command')
    artifacts = read_archive(sys.stdin.buffer) if action == 'publish' else None
    with (STATE / 'publish.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if artifacts is None:
            previous = STATE / 'previous.html'
            if not previous.is_file():
                raise ValueError('No previous friends release is available')
            switch_entry(previous.read_bytes())
        else:
            index = artifacts.pop('index.html')
            switch_entry(index, artifacts)
    print('Friends release operation verified.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, tarfile.TarError) as error:
        sys.exit(f'Friends deployment failed: {error}')
