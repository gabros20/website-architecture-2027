import { bigint, boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { user, session } from "../account/tables.server.ts";

// Logging in from other apps. Better Auth reads and writes these: keep the names. Tokens are kept as hashes.
const when = (name: string) => timestamp(name, { withTimezone: true });
const list = (name: string) => text(name).array();
const person = () => text("user_id").references(() => user.id, { onDelete: "cascade" });
const app = () => text("client_id").notNull();
const login = () => text("session_id").references(() => session.id, { onDelete: "set null" });

/** The keys that sign the logins. The private half is encrypted with BETTER_AUTH_SECRET. */
export const jwks = pgTable("jwks", {
  id: text().primaryKey(),
  publicKey: text("public_key").notNull(),
  privateKey: text("private_key").notNull(),
  createdAt: when("created_at").notNull(),
  expiresAt: when("expires_at"),
  alg: text(),
  crv: text(),
});

/** An app that asked for access once. `clientId` is the address where it describes itself. */
export const oauthClient = pgTable(
  "oauth_client",
  {
    id: text().primaryKey(),
    clientId: text("client_id").notNull().unique(),
    clientSecret: text("client_secret"),
    clientDiscoveryId: text("client_discovery_id"),
    disabled: boolean().default(false),
    skipConsent: boolean("skip_consent"),
    enableEndSession: boolean("enable_end_session"),
    subjectType: text("subject_type"),
    scopes: list("scopes"),
    clientCredentialsScopes: list("client_credentials_scopes"),
    userId: person(),
    createdAt: when("created_at"),
    updatedAt: when("updated_at"),
    name: text(),
    uri: text(),
    icon: text(),
    contacts: list("contacts"),
    tos: text(),
    policy: text(),
    softwareId: text("software_id"),
    softwareVersion: text("software_version"),
    softwareStatement: text("software_statement"),
    redirectUris: list("redirect_uris").notNull(),
    postLogoutRedirectUris: list("post_logout_redirect_uris"),
    backchannelLogoutUri: text("backchannel_logout_uri"),
    backchannelLogoutSessionRequired: boolean("backchannel_logout_session_required"),
    tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
    applicationType: text("application_type"),
    jwks: text(),
    jwksUri: text("jwks_uri"),
    grantTypes: list("grant_types"),
    responseTypes: list("response_types"),
    requirePKCE: boolean("require_pkce"),
    dpopBoundAccessTokens: boolean("dpop_bound_access_tokens"),
    referenceId: text("reference_id"),
    metadata: jsonb(),
  },
  (t) => [index().on(t.userId)],
);

/** What a login is good for: the address of our MCP server. */
export const oauthResource = pgTable("oauth_resource", {
  id: text().primaryKey(),
  identifier: text().notNull().unique(),
  name: text().notNull(),
  accessTokenTtl: bigint("access_token_ttl", { mode: "number" }),
  refreshTokenTtl: bigint("refresh_token_ttl", { mode: "number" }),
  signingAlgorithm: text("signing_algorithm"),
  signingKeyId: text("signing_key_id"),
  allowedScopes: list("allowed_scopes"),
  customClaims: jsonb("custom_claims"),
  dpopBoundAccessTokensRequired: boolean("dpop_bound_access_tokens_required"),
  disabled: boolean().default(false),
  createdAt: when("created_at"),
  updatedAt: when("updated_at"),
  policyVersion: bigint("policy_version", { mode: "number" }),
  metadata: jsonb(),
});

export const oauthClientResource = pgTable(
  "oauth_client_resource",
  {
    id: text().primaryKey(),
    clientId: app().references(() => oauthClient.clientId, { onDelete: "cascade" }),
    resourceId: text("resource_id")
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: "cascade" }),
    metadata: jsonb(),
    createdAt: when("created_at"),
  },
  (t) => [uniqueIndex().on(t.clientId, t.resourceId), index().on(t.resourceId)],
);

export const oauthRefreshToken = pgTable(
  "oauth_refresh_token",
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    clientId: app().references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: login(),
    userId: person().notNull(),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: list("resources"),
    requestedUserInfoClaims: list("requested_user_info_claims"),
    expiresAt: when("expires_at"),
    createdAt: when("created_at"),
    revoked: when("revoked"),
    rotatedAt: when("rotated_at"),
    rotationReplayResponse: text("rotation_replay_response"),
    rotationReplayExpiresAt: when("rotation_replay_expires_at"),
    authTime: when("auth_time"),
    confirmation: jsonb(),
    scopes: list("scopes").notNull(),
  },
  (t) => [
    index().on(t.clientId),
    index().on(t.sessionId),
    index().on(t.userId, t.clientId),
    index().on(t.authorizationCodeId),
  ],
);

export const oauthAccessToken = pgTable(
  "oauth_access_token",
  {
    id: text().primaryKey(),
    token: text().unique(),
    clientId: app().references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: login(),
    userId: person(),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: list("resources"),
    requestedUserInfoClaims: list("requested_user_info_claims"),
    refreshId: text("refresh_id").references(() => oauthRefreshToken.id, { onDelete: "cascade" }),
    expiresAt: when("expires_at"),
    createdAt: when("created_at"),
    revoked: when("revoked"),
    confirmation: jsonb(),
    scopes: list("scopes").notNull(),
  },
  (t) => [
    index().on(t.clientId),
    index().on(t.sessionId),
    index().on(t.userId),
    index().on(t.refreshId),
    index().on(t.authorizationCodeId),
  ],
);

/** What a person said yes to. Without its row here no call of an app gets through, whatever its login says. */
export const oauthConsent = pgTable(
  "oauth_consent",
  {
    id: text().primaryKey(),
    clientId: app().references(() => oauthClient.clientId, { onDelete: "cascade" }),
    userId: person(),
    referenceId: text("reference_id"),
    resources: list("resources"),
    requestedUserInfoClaims: list("requested_user_info_claims"),
    scopes: list("scopes").notNull(),
    createdAt: when("created_at"),
    updatedAt: when("updated_at"),
  },
  (t) => [index().on(t.userId, t.clientId), index().on(t.clientId)],
);

export const oauthClientAssertion = pgTable("oauth_client_assertion", {
  id: text().primaryKey(),
  expiresAt: when("expires_at").notNull(),
});
