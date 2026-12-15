import jwt
from conftest import create_meeting, guest, new_session, register

from src.core.artifacts.constants.default import get_settings


def _livekit_claims(token: str) -> dict:
    s = get_settings()
    return jwt.decode(
        token, s.LIVEKIT_API_SECRET, algorithms=["HS256"], options={"verify_aud": False}
    )


def test_host_and_guest_join(client, livekit):
    host = register(client)
    code = create_meeting(host, title="Sync")["code"]

    res = host.post(f"/meetings/{code}/join", json={}).json()
    assert res["status"] == "admitted" and res["is_host"] is True
    assert res["room"]["title"] == "Sync"
    conn = res["connection"]
    claims = _livekit_claims(conn["token"])
    assert claims["sub"] == conn["participant_identity"]
    assert claims["name"] == "Host"
    assert claims["video"]["room"] == code and claims["video"]["roomJoin"] is True
    assert claims["video"].get("roomAdmin") is not True  # moderation goes through the API
    assert livekit.rooms[code]["host_id"] == res["room"]["host_id"]
    assert host.get(f"/meetings/{code}/details").json()["started_at"] is not None

    g = guest(client, "Gus")
    res = g.post(f"/meetings/{code}/join", json={}).json()
    assert res["status"] == "admitted" and res["is_host"] is False
    # Two tabs of the same person get distinct LiveKit identities.
    again = g.post(f"/meetings/{code}/join", json={}).json()
    assert again["connection"]["participant_identity"] != res["connection"]["participant_identity"]


def test_join_rejections(client):
    host = register(client)
    code = create_meeting(host, passcode="secret1")["code"]
    g = guest(client)

    assert new_session(client).post(f"/meetings/{code}/join", json={}).status_code == 401
    bad = g.post(f"/meetings/{code}/join", json={"passcode": "nope"})
    assert bad.status_code == 403 and bad.json()["detail"]["code"] == "bad_passcode"
    assert (
        g.post(f"/meetings/{code}/join", json={"passcode": "secret1"}).json()["status"]
        == "admitted"
    )
    # Host needs no passcode.
    assert host.post(f"/meetings/{code}/join", json={}).json()["status"] == "admitted"

    host.patch(f"/meetings/{code}", json={"is_locked": True})
    locked = guest(client).post(f"/meetings/{code}/join", json={"passcode": "secret1"})
    assert locked.status_code == 423 and locked.json()["detail"]["code"] == "locked"
    assert host.post(f"/meetings/{code}/join", json={}).status_code == 200

    host.post(f"/meetings/{code}/end")
    ended = g.post(f"/meetings/{code}/join", json={"passcode": "secret1"})
    assert ended.status_code == 410 and ended.json()["detail"]["code"] == "ended"


def test_waiting_room(client):
    host = register(client)
    code = create_meeting(host, waiting_room=True)["code"]
    assert host.post(f"/meetings/{code}/join", json={}).json()["status"] == "admitted"

    wanda = guest(client, "Wanda")
    w = wanda.post(f"/meetings/{code}/join", json={}).json()
    assert w["status"] == "waiting" and w["connection"] is None
    ticket = w["ticket"]
    # Re-requesting (page reload) keeps the same place in line.
    assert wanda.post(f"/meetings/{code}/join", json={}).json()["ticket"] == ticket
    assert wanda.get(f"/meetings/{code}/lobby/{ticket}").json()["status"] == "waiting"

    # Only the host sees and manages the lobby; nobody else can poll your ticket.
    assert wanda.get(f"/meetings/{code}/lobby").status_code == 403
    assert guest(client).get(f"/meetings/{code}/lobby/{ticket}").status_code == 404
    lobby = host.get(f"/meetings/{code}/lobby").json()
    assert [(x["ticket"], x["name"]) for x in lobby] == [(ticket, "Wanda")]

    assert host.post(f"/meetings/{code}/lobby/{ticket}/admit").json() == {"ok": True, "affected": 1}
    admitted = wanda.get(f"/meetings/{code}/lobby/{ticket}").json()
    assert admitted["status"] == "admitted" and admitted["connection"]["token"]
    assert host.get(f"/meetings/{code}/lobby").json() == []
    # Once admitted, rejoining skips the lobby.
    assert wanda.post(f"/meetings/{code}/join", json={}).json()["status"] == "admitted"

    dan = guest(client, "Dan")
    d_ticket = dan.post(f"/meetings/{code}/join", json={}).json()["ticket"]
    host.post(f"/meetings/{code}/lobby/{d_ticket}/deny")
    assert dan.get(f"/meetings/{code}/lobby/{d_ticket}").json()["status"] == "denied"
    assert dan.get(f"/meetings/{code}/lobby/{d_ticket}").status_code == 404

    # Turning the waiting room off admits everyone still waiting.
    eve = guest(client, "Eve")
    e_ticket = eve.post(f"/meetings/{code}/join", json={}).json()["ticket"]
    host.patch(f"/meetings/{code}", json={"waiting_room": False})
    assert eve.get(f"/meetings/{code}/lobby/{e_ticket}").json()["status"] == "admitted"

    # A waiting guest can leave the line.
    host.patch(f"/meetings/{code}", json={"waiting_room": True})
    fay = guest(client, "Fay")
    f_ticket = fay.post(f"/meetings/{code}/join", json={}).json()["ticket"]
    assert fay.delete(f"/meetings/{code}/lobby/{f_ticket}").status_code == 204
    assert host.get(f"/meetings/{code}/lobby").json() == []


def test_moderation(client, livekit):
    host = register(client)
    code = create_meeting(host)["code"]
    host_pid = host.post(f"/meetings/{code}/join", json={}).json()["connection"][
        "participant_identity"
    ]
    vic = guest(client, "Vic")
    vic_pid = vic.post(f"/meetings/{code}/join", json={}).json()["connection"][
        "participant_identity"
    ]
    livekit.add_participant(code, host_pid)
    livekit.add_participant(code, vic_pid)

    # Guests cannot moderate.
    assert vic.post(f"/meetings/{code}/participants/{host_pid}/mute").status_code == 403

    assert host.post(f"/meetings/{code}/participants/{vic_pid}/mute").json()["affected"] == 1
    assert (
        host.post(f"/meetings/{code}/mute-all").json()["affected"] == 1
    )  # host's own mic untouched
    assert host.post(f"/meetings/{code}/participants/{vic_pid}/lower-hand").status_code == 200
    assert ("set_attributes", code, vic_pid, {"hand": ""}) in livekit.calls
    assert host.post(f"/meetings/{code}/participants/{host_pid}/remove").status_code == 400

    assert host.post(f"/meetings/{code}/participants/{vic_pid}/remove").status_code == 200
    assert ("remove_participant", code, vic_pid) in livekit.calls
    removed = vic.post(f"/meetings/{code}/join", json={})
    assert removed.status_code == 403 and removed.json()["detail"]["code"] == "removed"
    assert vic.get(f"/meetings/{code}/messages").status_code == 403


def test_chat(client, livekit):
    host = register(client)
    code = create_meeting(host)["code"]
    g = guest(client, "Gus")

    # Must have joined first.
    assert g.get(f"/meetings/{code}/messages").status_code == 403
    assert g.post(f"/meetings/{code}/messages", json={"text": "hi"}).status_code == 403

    g.post(f"/meetings/{code}/join", json={})
    sent = g.post(f"/meetings/{code}/messages", json={"text": "  hello all  "})
    assert sent.status_code == 201
    msg = sent.json()
    assert msg["text"] == "hello all" and msg["sender_name"] == "Gus"
    assert ("send_data", code, "chat", msg) == livekit.calls[-1]

    assert g.post(f"/meetings/{code}/messages", json={"text": "   "}).status_code == 422
    host.post(f"/meetings/{code}/messages", json={"text": "welcome"})
    history = host.get(f"/meetings/{code}/messages").json()
    assert [m["text"] for m in history] == ["hello all", "welcome"]
