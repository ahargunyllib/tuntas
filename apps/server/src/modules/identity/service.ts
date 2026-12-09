import type { BusinessId, CustomerId, DB } from "@tuntas/db";
import { Result } from "better-result";

import type { Executor } from "../../shared/database.ts";
import { upsertCustomer } from "../customer-channel/service.ts";
import type { CustomerConnection } from "../customer-channel/service.ts";
import type { SecretHeader } from "../tools/credentials.ts";
import { ToolCredentialsUnavailable } from "../tools/errors.ts";
import type { ToolEndpointNotAllowed } from "../tools/errors.ts";
import { checkEndpoint } from "../tools/policy.ts";
import type { ToolAccess } from "../tools/service.ts";
import {
  hashLinkToken,
  identityCredentialBinding,
  isRejection,
  redeemedTokenSchema,
} from "./policy.ts";
import {
  findBusinessIdentityEndpoint,
  findChannelCustomer,
  findRedeemedToken,
  insertRedeemedToken,
  markCustomerVerified,
  clearIdentityEndpoint,
  updateIdentityEndpoint,
} from "./repository.ts";

export interface IdentityEndpoint {
  endpoint: string;
  secretHeaders: SecretHeader[];
}

export const saveIdentityEndpoint = async (
  db: Executor,
  access: ToolAccess,
  businessId: BusinessId,
  { endpoint, secretHeaders }: IdentityEndpoint
): Promise<
  Result<
    { endpoint: string; credentialHeaderNames: string[] },
    ToolEndpointNotAllowed | ToolCredentialsUnavailable
  >
> => {
  const checked = checkEndpoint(endpoint, access.http.allowPrivateEndpoints);

  if (checked.isErr()) {
    return Result.err(checked.error);
  }

  const cipher = access.credentials;

  if (secretHeaders.length > 0 && cipher === null) {
    return Result.err(
      new ToolCredentialsUnavailable({
        message:
          "TOOL_CREDENTIALS_KEY is not set, so credentials can't be stored",
      })
    );
  }

  const saved = {
    endpoint: checked.value.toString(),
    credentialHeaderNames: secretHeaders.map(({ name }) => name),
  };

  await updateIdentityEndpoint(db, businessId, {
    identityEndpoint: saved.endpoint,
    identityCredentials:
      cipher === null || secretHeaders.length === 0
        ? null
        : cipher.encrypt(secretHeaders, identityCredentialBinding(businessId)),
    identityCredentialHeaderNames: saved.credentialHeaderNames,
  });

  return Result.ok(saved);
};

export const removeIdentityEndpoint = async (
  db: Executor,
  businessId: BusinessId
) => {
  await clearIdentityEndpoint(db, businessId);
};

export interface LinkRequest {
  sender: { externalId: string; displayName: string };
  token: string;
}

export type NotLinkedReason =
  | "no_identity_endpoint"
  | "token_used"
  | "token_rejected"
  | "endpoint_failed";

export type LinkOutcome =
  | { outcome: "linked"; customerId: CustomerId; repeated: boolean }
  | { outcome: "not_linked"; reason: NotLinkedReason };

const notLinked = (reason: NotLinkedReason): LinkOutcome => ({
  outcome: "not_linked",
  reason,
});

const earlierRedemption = async (
  db: DB,
  connection: CustomerConnection,
  request: LinkRequest,
  tokenHash: string
): Promise<LinkOutcome | null> => {
  const redeemed = await findRedeemedToken(
    db,
    connection.businessId,
    tokenHash
  );

  if (redeemed === undefined) {
    return null;
  }

  const customer = await findChannelCustomer(
    db,
    connection,
    request.sender.externalId
  );

  return customer?.id === redeemed.customerId
    ? { outcome: "linked", customerId: customer.id, repeated: true }
    : notLinked("token_used");
};

const redeemWithBusiness = async (
  access: ToolAccess,
  business: NonNullable<
    Awaited<ReturnType<typeof findBusinessIdentityEndpoint>>
  >,
  token: string,
  signal: AbortSignal
): Promise<Result<string, "token_rejected" | "endpoint_failed">> => {
  if (business.identityEndpoint === null) {
    return Result.err("endpoint_failed");
  }

  const headers =
    business.identityCredentials === null
      ? Result.ok([])
      : (access.credentials?.decrypt(
          business.identityCredentials,
          identityCredentialBinding(business.id)
        ) ?? Result.err(null));

  if (headers.isErr()) {
    return Result.err("endpoint_failed");
  }

  const response = await access.http.call(
    {
      endpoint: business.identityEndpoint,
      input: { token },
      secretHeaders: headers.value,
      idempotencyKey: null,
      customerRef: null,
    },
    signal
  );

  if (response.outcome === "failed") {
    return Result.err(
      isRejection(response.httpStatus) ? "token_rejected" : "endpoint_failed"
    );
  }

  const redeemed = redeemedTokenSchema.safeParse(response.result);

  return redeemed.success
    ? Result.ok(redeemed.data.customerRef)
    : Result.err("endpoint_failed");
};

export const linkCustomerIdentity = async (
  db: DB,
  access: ToolAccess,
  connection: CustomerConnection,
  request: LinkRequest,
  signal: AbortSignal
): Promise<LinkOutcome> => {
  const business = await findBusinessIdentityEndpoint(
    db,
    connection.businessId
  );

  if (business?.identityEndpoint === null || business === undefined) {
    return notLinked("no_identity_endpoint");
  }

  const tokenHash = hashLinkToken(request.token);

  const earlier = await earlierRedemption(db, connection, request, tokenHash);

  if (earlier !== null) {
    return earlier;
  }

  const customerRef = await redeemWithBusiness(
    access,
    business,
    request.token,
    signal
  );

  if (customerRef.isErr()) {
    return notLinked(customerRef.error);
  }

  return await db.transaction(async (tx): Promise<LinkOutcome> => {
    const customerId = await upsertCustomer(tx, connection, request.sender);

    const redeemed = await insertRedeemedToken(tx, {
      businessId: connection.businessId,
      tokenHash,
      customerId,
    });

    if (redeemed === undefined) {
      return notLinked("token_used");
    }

    await markCustomerVerified(
      tx,
      connection.businessId,
      customerId,
      customerRef.value
    );

    return { outcome: "linked", customerId, repeated: false };
  });
};
