export interface Meeting {
  code: string;
  title: string;
  passcode: string | null;
  waiting_room: boolean;
  is_locked: boolean;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  join_url: string;
}

export interface MeetingPublic {
  code: string;
  title: string;
  host_name: string;
  requires_passcode: boolean;
  waiting_room: boolean;
  ended: boolean;
}

export interface LiveKitConnection {
  server_url: string;
  token: string;
  participant_identity: string;
}

export interface RoomInfo {
  code: string;
  title: string;
  host_id: string;
}

export interface JoinResponse {
  status: "admitted" | "waiting" | "denied";
  is_host: boolean;
  room: RoomInfo;
  ticket: string | null;
  connection: LiveKitConnection | null;
}

export interface WaitingGuest {
  ticket: string;
  name: string;
  kind: "user" | "guest";
  requested_at: number;
}

export interface ChatMessage {
  id: string;
  sender_identity: string;
  sender_name: string;
  text: string;
  created_at: string;
}

/** LiveKit room metadata, written by the API (see room_metadata in the API). */
export interface RoomMetadata {
  code: string;
  title: string;
  host_id: string;
  locked: boolean;
  waiting_room: boolean;
  started_at: string | null;
}

export type ApiErrorCode =
  | "not_found"
  | "ended"
  | "removed"
  | "bad_passcode"
  | "locked"
  | "not_host"
  | "not_member"
  | "rate_limited"
  | "media_server_unavailable";
