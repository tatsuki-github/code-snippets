from unittest import mock

import pytest
from azure.core.credentials import AccessToken, AccessTokenInfo
from azure.identity import ChainedTokenCredential, DefaultAzureCredential

import azure_credential as ac
from azure_credential import (
    bearer_header,
    build_credential,
    close_credential,
    detect_credential_kind,
    get_access_token,
    get_credential,
    seconds_until_expiry,
)


def test_detect_local_is_developer():
    assert detect_credential_kind({}) == "developer"


def test_detect_app_service_and_functions():
    assert detect_credential_kind({"IDENTITY_ENDPOINT": "http://localhost:8081/msi/token"}) == "managed_identity"
    assert detect_credential_kind({"MSI_ENDPOINT": "http://x"}) == "managed_identity"
    assert detect_credential_kind({"WEBSITE_SITE_NAME": "my-func"}) == "managed_identity"


def test_detect_aks_workload_identity():
    assert detect_credential_kind({"AZURE_FEDERATED_TOKEN_FILE": "/var/run/token"}) == "workload_identity"


def test_explicit_kind_wins_and_is_validated():
    assert detect_credential_kind({"AZURE_CREDENTIAL_KIND": "Chained", "IDENTITY_ENDPOINT": "x"}) == "chained"
    with pytest.raises(ValueError, match="AZURE_CREDENTIAL_KIND"):
        detect_credential_kind({"AZURE_CREDENTIAL_KIND": "secret"})


def test_managed_identity_user_assigned_when_client_id():
    with mock.patch.object(ac, "ManagedIdentityCredential") as mi:
        build_credential({"IDENTITY_ENDPOINT": "x", "AZURE_CLIENT_ID": "00000000-0000-0000-0000-000000000001"})
        mi.assert_called_once_with(client_id="00000000-0000-0000-0000-000000000001")
    with mock.patch.object(ac, "ManagedIdentityCredential") as mi:
        build_credential({"IDENTITY_ENDPOINT": "x"})
        mi.assert_called_once_with(client_id=None)  # システム割り当て


def test_developer_excludes_managed_identity():
    with mock.patch.object(ac, "DefaultAzureCredential") as dac:
        build_credential({})
        kwargs = dac.call_args.kwargs
        assert kwargs["exclude_managed_identity_credential"] is True
        assert kwargs["exclude_environment_credential"] is True


def test_real_classes_are_constructed_without_network():
    assert isinstance(build_credential({}), DefaultAzureCredential)
    assert isinstance(build_credential({"AZURE_CREDENTIAL_KIND": "chained"}), ChainedTokenCredential)


def test_get_credential_is_shared_and_closable():
    close_credential()
    fake = mock.Mock()
    with mock.patch.object(ac, "build_credential", return_value=fake) as build:
        assert get_credential() is get_credential()
        assert build.call_count == 1
        close_credential()
        fake.close.assert_called_once()
        get_credential()
        assert build.call_count == 2
    close_credential()


def test_get_access_token_prefers_token_info():
    cred = mock.Mock(spec=["get_token_info"])
    cred.get_token_info.return_value = AccessTokenInfo("tok", 2000)
    assert get_access_token(cred, "https://storage.azure.com/.default").token == "tok"
    cred.get_token_info.assert_called_once_with("https://storage.azure.com/.default")


def test_get_access_token_falls_back_to_get_token_and_checks_scope():
    cred = mock.Mock(spec=["get_token"])
    cred.get_token.return_value = AccessToken("old", 1500)
    info = get_access_token(cred, "https://vault.azure.net/.default")
    assert (info.token, info.expires_on) == ("old", 1500)
    assert seconds_until_expiry(info, now=1000) == 500
    assert bearer_header(cred, "https://vault.azure.net/.default") == {"Authorization": "Bearer old"}
    with pytest.raises(ValueError, match=".default"):
        get_access_token(cred, "https://vault.azure.net")
