from conftest import create_meeting, guest, new_session, register


def test_register_login_me_logout(client):
    s = register(client, "a@example.com", "Alice")
    me = s.get("/auth/me").json()
    assert me["display_name"] == "Alice" and me["kind"] == "user" and me["email"] == "a@example.com"

    fresh = new_session(client)
    res = fresh.post("/auth/login", json={"email": "A@Example.com", "password": "password123"})
    assert res.status_code == 200
    assert res.cookies.get("access_token")
    # Bearer header works as well as the cookie.
    bearer = new_session(client).get(
        "/auth/me", headers={"Authorization": f"Bearer {res.json()['access_token']}"}
    )
    assert bearer.json()["display_name"] == "Alice"

    assert fresh.post("/auth/logout").status_code == 200
    assert fresh.get("/auth/me").status_code == 401


def test_register_duplicate_and_bad_login(client):
    register(client, "a@example.com")
    s = new_session(client)
    res = s.post(
        "/auth/register",
        json={"email": "a@example.com", "password": "password123", "display_name": "X"},
    )
    assert res.status_code == 409
    assert (
        s.post("/auth/login", json={"email": "a@example.com", "password": "wrong"}).status_code
        == 401
    )
    assert (
        s.post("/auth/login", json={"email": "nobody@example.com", "password": "x"}).status_code
        == 401
    )


def test_unauthenticated_and_bad_token(client):
    s = new_session(client)
    assert s.get("/auth/me").status_code == 401
    assert s.get("/auth/me", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_guest_cannot_host(client):
    g = guest(client, "Gus")
    assert g.get("/auth/me").json()["kind"] == "guest"
    assert g.post("/meetings", json={}).status_code == 403


def test_meeting_crud(client, livekit):
    host = register(client)
    other = register(client, "o@example.com", "Other")
    m = create_meeting(host, title="Standup", passcode="abcd1234", waiting_room=True)
    code = m["code"]
    assert len(code) == 12 and m["passcode"] == "abcd1234" and m["join_url"].endswith(f"/m/{code}")

    public = new_session(client).get(f"/meetings/{code}").json()
    assert public == {
        "code": code,
        "title": "Standup",
        "host_name": "Host",
        "requires_passcode": True,
        "waiting_room": True,
        "ended": False,
    }
    assert new_session(client).get("/meetings/aaa-bbbb-ccc").status_code == 404

    assert [x["code"] for x in host.get("/meetings").json()] == [code]
    assert other.get("/meetings").json() == []
    assert other.get(f"/meetings/{code}/details").status_code == 403
    assert (
        other.patch(f"/meetings/{code}", json={"is_locked": True}).json()["detail"]["code"]
        == "not_host"
    )

    res = host.patch(f"/meetings/{code}", json={"is_locked": True, "passcode": ""})
    assert (
        res.status_code == 200
        and res.json()["is_locked"] is True
        and res.json()["passcode"] is None
    )
    assert ("update_room_metadata", code) == livekit.calls[-1][:2]
    assert livekit.calls[-1][2]["locked"] is True

    ended = host.post(f"/meetings/{code}/end").json()
    assert ended["ended_at"] is not None
    assert ("delete_room", code) in livekit.calls
    assert host.get(f"/meetings/{code}").json()["ended"] is True

    assert host.delete(f"/meetings/{code}").status_code == 204
    assert host.get(f"/meetings/{code}").status_code == 404


def test_meeting_defaults_and_validation(client):
    host = register(client)
    assert create_meeting(host)["title"] == "Host's meeting"
    assert host.post("/meetings", json={"passcode": "a b"}).status_code == 422
    assert host.post("/meetings", json={"passcode": "abc"}).status_code == 422


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/health/ready").json() == {"status": "ready"}
    assert client.get("/system-info").json()["name"] == "Meetlane"
