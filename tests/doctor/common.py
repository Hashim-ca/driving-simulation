"""What the doctor's browser parts share: a small web server, Chrome or Safari's engine, processor time by process."""
import functools
import http.server
import os
import threading

TICKS = os.sysconf('SC_CLK_TCK')
CHROME = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)  # None: Playwright's own
CHROME_FLAGS = [
    '--js-flags=--expose-gc', '--enable-precise-memory-info', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage',
]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(folder):
    """Serves a build folder on a free port and returns its address."""
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=folder))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_port}'


def launch(playwright, webkit=False):
    if webkit:
        return playwright.webkit.launch()
    return playwright.chromium.launch(executable_path=CHROME, args=CHROME_FLAGS)


def _stat(path):
    with open(path) as f:
        return f.read().rsplit(')', 1)[1].split()


def family():
    """This process and everything it has started."""
    children = {}
    for pid in filter(str.isdigit, os.listdir('/proc')):
        try:
            children.setdefault(int(_stat(f'/proc/{pid}/stat')[1]), []).append(int(pid))
        except OSError:
            pass
    found, todo = [], [os.getpid()]
    while todo:
        pid = todo.pop()
        found.append(pid)
        todo += children.get(pid, [])
    return found


def processor(pids):
    """Processor seconds so far: 'own' = the page's main thread, 'page' = its whole process with workers, 'chip' = the process that draws."""
    out = {'own': 0, 'page': 0, 'chip': 0}
    for pid in pids:
        try:
            with open(f'/proc/{pid}/cmdline') as f:
                line = f.read()
            is_page = '--type=renderer' in line or 'WebProcess' in line
            is_chip = '--type=gpu-process' in line or 'GPUProcess' in line
            if not is_page and not is_chip:
                continue
            seconds = sum(map(int, _stat(f'/proc/{pid}/stat')[11:13])) / TICKS
            if is_chip:
                out['chip'] += seconds
            elif seconds > out['page']:  # Chrome keeps a spare, idle page process
                out['page'] = seconds
                out['own'] = sum(map(int, _stat(f'/proc/{pid}/task/{pid}/stat')[11:13])) / TICKS
        except OSError:
            pass
    return out


def spent(pid):
    """Nanoseconds all threads of a process have run so far: finer than the ticks above."""
    total = 0
    for task in os.listdir(f'/proc/{pid}/task'):
        try:
            with open(f'/proc/{pid}/task/{task}/schedstat') as f:
                total += int(f.read().split()[0])
        except OSError:
            pass
    return total


def chip_process(pids):
    for pid in pids:
        with open(f'/proc/{pid}/cmdline') as f:
            if '--type=gpu-process' in f.read():
                return pid
    return None
