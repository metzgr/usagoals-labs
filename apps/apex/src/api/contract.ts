import type {
  ApiOperationId,
  ApiSuccessResponse,
} from "@/api/generated/openapi";

/**
 * Bind a locally named frontend response type to an OpenAPI operation.
 *
 * Both assignments are checked: neither side may add, remove, require, or
 * change a field without failing TypeScript compilation.
 */
export type ApiResponseContract<
  Operation extends ApiOperationId,
  Local,
> = WireCompatible<ApiSuccessResponse<Operation>, Local> extends true
  ? Local
  : ApiContractMismatch<Operation>;

interface ApiContractMismatch<Operation extends ApiOperationId> {
  readonly __frontend_api_contract_mismatch__: Operation;
}

type WireCompatible<Wire, Local, Depth extends unknown[] = []> =
  Depth["length"] extends 6
    ? true
    : NonNullable<Wire> extends ReadonlyArray<infer WireItem>
  ? NonNullable<Local> extends ReadonlyArray<infer LocalItem>
    ? WireCompatible<WireItem, LocalItem, [...Depth, unknown]>
    : false
  : NonNullable<Wire> extends object
    ? NonNullable<Local> extends object
      ? ObjectFieldsCompatible<NonNullable<Wire>, NonNullable<Local>, Depth>
      : false
    : [
          | Extract<NonNullable<Wire>, NonNullable<Local>>
          | Extract<NonNullable<Local>, NonNullable<Wire>>
        ] extends [never]
      ? false
      : true;

type ObjectFieldsCompatible<
  Wire extends object,
  Local extends object,
  Depth extends unknown[],
> =
  Exclude<keyof Local, keyof Wire> extends never
    ? false extends {
        [Key in keyof Local]-?: Key extends keyof Wire
          ? WireCompatible<Wire[Key], Local[Key], [...Depth, unknown]>
          : false;
      }[keyof Local]
      ? false
      : true
    : false;

export type { ApiOperationId, ApiSuccessResponse };
