import threading
import time

import requests

user_agent = "logotest (https://logotest.toolforge.org; tools.logotest@toolforge.org)"


# shown to people as it is
class Problem(Exception):
    pass


def fetch(url, **params):
    try:
        response = requests.get(url, params=params, headers={"User-Agent": user_agent}, timeout=20)
        response.raise_for_status()
    except requests.RequestException as error:
        raise Problem("The project did not answer. Please try again in a moment.") from error
    return response


class Cache:
    def __init__(self, seconds, size):
        self.seconds, self.size = seconds, size
        self.kept, self.locks = {}, {}
        self.lock = threading.Lock()

    def get(self, key, make):
        with self.lock:
            lock = self.locks.setdefault(key, threading.Lock())
        with lock:
            found = self.kept.get(key)
            if found and time.monotonic() - found[0] < self.seconds:
                return found[1]
            try:
                value = make()
            except Problem:
                # use the old one
                if found:
                    return found[1]
                # or wrong names would pile up
                with self.lock:
                    self.locks.pop(key, None)
                raise
            with self.lock:
                self.kept.pop(key, None)
                self.kept[key] = (time.monotonic(), value)
                while len(self.kept) > self.size:
                    old = next(iter(self.kept))
                    del self.kept[old]
                    self.locks.pop(old, None)
            return value
