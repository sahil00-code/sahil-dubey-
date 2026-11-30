"""tally: a local-first personal finance tracker for the terminal."""

__version__ = "0.1.0"


class TallyError(Exception):
    """A user-facing error: printed without a traceback and exits with status 1."""
