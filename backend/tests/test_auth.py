from __future__ import annotations

import os
import time

os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-secret-test-secret-test-secret-1234")

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from jose import jwk, jwt

import dependencies
from dependencies import CurrentUser, get_current_user

SECRET = os.environ["SUPABASE_JWT_SECRET"]
ISSUER = "https://test.supabase.co/auth/v1"

app = FastAPI()


@app.get("/whoami")
def whoami(user: CurrentUser = Depends(get_current_user)):
    return {"id": user.id, "email": user.email}


client = TestClient(app)


def make_token(secret=SECRET, algorithm="HS256", headers=None, **overrides) -> str:
    claims = {
        "sub": "user-123",
        "email": "me@example.com",
        "aud": "authenticated",
        "role": "authenticated",
        "iss": ISSUER,
        "exp": int(time.time()) + 300,
    }
    claims.update(overrides)
    claims = {key: value for key, value in claims.items() if value is not None}
    return jwt.encode(claims, secret, algorithm=algorithm, headers=headers)


def call(token: str | None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.get("/whoami", headers=headers)


def test_valid_hs256_token_is_accepted():
    response = call(make_token())
    assert response.status_code == 200
    assert response.json() == {"id": "user-123", "email": "me@example.com"}


def test_missing_header_is_401():
    assert call(None).status_code == 401


def test_expired_token_is_rejected():
    assert call(make_token(exp=int(time.time()) - 10)).status_code == 401


def test_token_without_expiry_is_rejected():
    assert call(make_token(exp=None)).status_code == 401


def test_wrong_secret_is_rejected():
    assert call(make_token(secret="another-secret-another-secret-12345")).status_code == 401


def test_wrong_audience_is_rejected():
    assert call(make_token(aud="something-else")).status_code == 401


def test_wrong_issuer_is_rejected():
    assert call(make_token(iss="https://evil.example.com/auth/v1")).status_code == 401


def test_anon_role_is_rejected():
    assert call(make_token(role="anon")).status_code == 401


def test_token_without_subject_is_rejected():
    assert call(make_token(sub=None)).status_code == 401


def test_unsupported_algorithm_is_rejected():
    token = jwt.encode({"sub": "x"}, SECRET, algorithm="HS512")
    assert call(token).status_code == 401


def test_garbage_token_is_rejected():
    assert call("not-a-jwt").status_code == 401


def test_es256_token_is_verified_against_jwks(monkeypatch):
    private_key = ec.generate_private_key(ec.SECP256R1())
    private_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    public_pem = private_key.public_key().public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    public_jwk = jwk.construct(public_pem, algorithm="ES256").to_dict()
    public_jwk["kid"] = "key-1"
    monkeypatch.setattr(dependencies, "_fetch_jwks", lambda force=False: {"key-1": public_jwk})

    good = make_token(secret=private_pem, algorithm="ES256", headers={"kid": "key-1"})
    assert call(good).status_code == 200

    unknown_kid = make_token(secret=private_pem, algorithm="ES256", headers={"kid": "other"})
    assert call(unknown_kid).status_code == 401


def _es256_key():
    private_key = ec.generate_private_key(ec.SECP256R1())
    private_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    public_pem = private_key.public_key().public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    public_jwk = jwk.construct(public_pem, algorithm="ES256").to_dict()
    public_jwk["kid"] = "key-1"
    return private_pem, public_jwk


def test_algorithm_that_does_not_match_the_key_type_is_401_not_500(monkeypatch):
    _, public_jwk = _es256_key()
    monkeypatch.setattr(dependencies, "_fetch_jwks", lambda force=False: {"key-1": public_jwk})
    # Header claims RS256 but the published key is an EC key.
    token = jwt.encode(
        {"sub": "x", "aud": "authenticated", "role": "authenticated", "iss": ISSUER,
         "exp": int(time.time()) + 60},
        SECRET, algorithm="HS256", headers={"kid": "key-1"},
    )
    header, payload, signature = token.split(".")
    import base64, json
    forged_header = base64.urlsafe_b64encode(
        json.dumps({"alg": "RS256", "kid": "key-1", "typ": "JWT"}).encode()
    ).rstrip(b"=").decode()
    assert call(f"{forged_header}.{payload}.{signature}").status_code == 401


def test_hs256_token_is_401_when_no_secret_is_configured(monkeypatch):
    monkeypatch.setattr(dependencies.settings, "supabase_jwt_secret", "")
    assert call(make_token()).status_code == 401


def test_unknown_kid_does_not_refetch_keys_on_every_request(monkeypatch):
    private_pem, public_jwk = _es256_key()
    calls = []

    class FakeResponse:
        def raise_for_status(self):
            pass

        def json(self):
            return {"keys": [public_jwk]}

    def fake_get(url, timeout):
        calls.append(url)
        return FakeResponse()

    monkeypatch.setattr(dependencies.httpx, "get", fake_get)
    monkeypatch.setattr(dependencies, "_jwks_cache", {"keys": {}, "fetched_at": 0.0})

    bad = make_token(secret=private_pem, algorithm="ES256", headers={"kid": "forged"})
    for _ in range(5):
        assert call(bad).status_code == 401

    # One fetch to load the keys; the unknown kid must not trigger more within the cooldown.
    assert len(calls) == 1
