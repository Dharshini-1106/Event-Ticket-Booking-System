from pwdlib import PasswordHash
from pwdlib.exceptions import PwdlibError
from pwdlib.hashers.argon2 import Argon2Hasher

_password_hash = PasswordHash((Argon2Hasher(),))


def hash_password(password: str) -> str:
    """Hash a password with Argon2 before it is stored."""
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Check a password against an Argon2 hash without leaking hash errors."""
    if not isinstance(password_hash, str) or not password_hash:
        return False
    try:
        return _password_hash.verify(password, password_hash)
    except PwdlibError:
        return False
