export type IdentityKind = "user" | "guest";

export interface Identity {
  id: string;
  display_name: string;
  email: string | null;
  kind: IdentityKind;
}
