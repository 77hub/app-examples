// 企企 JSF 沙箱预置模块与全局运行环境类型声明（供本地 tsc --noEmit 使用）
declare module '@qiqi/dayjs' {
  export type QiqiDayjsInput = Date | string | number;
  export type QiqiDayjsInclusivity = '()' | '[]' | '[)' | '(]';

  export interface QiqiDayjsApi {
    add(date: QiqiDayjsInput, amount: number, unit?: string): Date;
    subtract(date: QiqiDayjsInput, amount: number, unit?: string): Date;
    startOf(date: QiqiDayjsInput, unit: string): Date;
    endOf(date: QiqiDayjsInput, unit: string): Date;
    diff(d1: QiqiDayjsInput, d2: QiqiDayjsInput, unit?: string): number;
    daysInMonth(date: QiqiDayjsInput): number;
    isBefore(d1: QiqiDayjsInput, d2: QiqiDayjsInput, unit?: string): boolean;
    isAfter(d1: QiqiDayjsInput, d2: QiqiDayjsInput, unit?: string): boolean;
    isSame(d1: QiqiDayjsInput, d2: QiqiDayjsInput, unit?: string): boolean;
    isBetween(
      date: QiqiDayjsInput,
      start: QiqiDayjsInput,
      end: QiqiDayjsInput,
      unit?: string | null,
      inclusivity?: QiqiDayjsInclusivity,
    ): boolean;
    isToday(date: QiqiDayjsInput): boolean;
    format(date: QiqiDayjsInput, fmt?: string): string;
  }

  export const add: QiqiDayjsApi['add'];
  export const subtract: QiqiDayjsApi['subtract'];
  export const startOf: QiqiDayjsApi['startOf'];
  export const endOf: QiqiDayjsApi['endOf'];
  export const diff: QiqiDayjsApi['diff'];
  export const daysInMonth: QiqiDayjsApi['daysInMonth'];
  export const isBefore: QiqiDayjsApi['isBefore'];
  export const isAfter: QiqiDayjsApi['isAfter'];
  export const isSame: QiqiDayjsApi['isSame'];
  export const isBetween: QiqiDayjsApi['isBetween'];
  export const isToday: QiqiDayjsApi['isToday'];
  export const format: QiqiDayjsApi['format'];

  const dayjs: Readonly<QiqiDayjsApi>;
  export default dayjs;
}

declare module '@qiqi/util' {
  export type QiqiUtilIteratee<T = any> =
    | ((value: T, keyOrIndex?: any, collection?: any) => unknown)
    | string
    | readonly [string, unknown]
    | Record<string, unknown>;

  export interface QiqiUtilApi {
    isEmpty(value: unknown): boolean;
    isNumber(value: unknown): boolean;
    isPlainObject(value: unknown): boolean;
    isDate(value: unknown): boolean;
    isArray(value: unknown): value is unknown[];
    castArray<T>(value?: T | T[]): T[];
    cloneDeep<T>(value: T): T;
    get(object: unknown, path: string | readonly string[], defaultValue?: unknown): unknown;
    set<T extends Record<string, unknown>>(object: T, path: string | readonly string[], value: unknown): T;
    merge<T extends Record<string, unknown>>(object: T, ...sources: Record<string, unknown>[]): T;
    keys(object: Record<string, unknown> | null | undefined): string[];
    values<T = unknown>(object: Record<string, T> | null | undefined): T[];
    defaultTo<T>(value: T | null | undefined, defaultValue: T): T;
    forEach<T>(
      collection: readonly T[] | null | undefined,
      iteratee: (value: T, index: number, collection: readonly T[]) => unknown,
    ): readonly T[] | null | undefined;
    forEach<T>(
      collection: Record<string, T> | null | undefined,
      iteratee: (value: T, key: string, collection: Record<string, T>) => unknown,
    ): Record<string, T> | null | undefined;
    forEach(
      collection: string | null | undefined,
      iteratee: (value: string, index: number, collection: string) => unknown,
    ): string | null | undefined;
    includes(
      collection: readonly unknown[] | Record<string, unknown> | string | null | undefined,
      value: unknown,
      fromIndex?: number,
    ): boolean;
    sortBy<T>(
      collection: readonly T[] | Record<string, T> | null | undefined,
      iteratees?: QiqiUtilIteratee<T> | ReadonlyArray<QiqiUtilIteratee<T>>,
    ): T[];
    every<T>(
      collection: readonly T[] | Record<string, T> | null | undefined,
      predicate?: QiqiUtilIteratee<T>,
    ): boolean;
    some<T>(
      collection: readonly T[] | Record<string, T> | null | undefined,
      predicate?: QiqiUtilIteratee<T>,
    ): boolean;
    filter<T>(
      collection: readonly T[] | Record<string, T> | null | undefined,
      predicate?: QiqiUtilIteratee<T>,
    ): T[];
    find<T>(
      collection: readonly T[] | Record<string, T> | null | undefined,
      predicate?: QiqiUtilIteratee<T>,
      fromIndex?: number,
    ): T | undefined;
    findLast<T>(
      collection: readonly T[] | Record<string, T> | null | undefined,
      predicate?: QiqiUtilIteratee<T>,
      fromIndex?: number,
    ): T | undefined;
    groupBy<T>(
      collection: readonly T[] | Record<string, T> | null | undefined,
      iteratee?: QiqiUtilIteratee<T>,
    ): Record<string, T[]>;
    ceil(n: number, precision?: number): number;
    floor(n: number, precision?: number): number;
    round(n: number, precision?: number): number;
    sum(values: readonly number[] | null | undefined): number;
  }
  const util: Readonly<QiqiUtilApi>;
  export default util;
}

declare module '@qiqi/math' {
  export type QiqiMathInput = number | string | QiqiMathDecimal;

  /**
   * JSF 沙箱 `@qiqi/math` 链式 Decimal 句柄对象（对齐 `ext-app-sandbox-bootstrap.ts` 的 `createSandboxMath`）：
   * - 所有算术运算方法均返回新的链式句柄对象，不会直接返回原生 `number`；
   * - 沙箱句柄暴露 `.value` 只读 getter、`.toNumber()` 与 `.toString()`（底层分别调用 `Decimal#toNumber()` 与 `Decimal#toString()`）；
   * - 链式计算完成后请读取 `.value`、`.toNumber()` 或 `.toString()` 获取原始值（例如 `math.add(0.1, 0.2).toNumber()`、`math.decimal(a).mul(b).toDP(2).toString()`）。
   */
  export interface QiqiMathDecimal {
    readonly value: number;
    toNumber(): number;
    toString(): string;
    add(n: QiqiMathInput): QiqiMathDecimal;
    sub(n: QiqiMathInput): QiqiMathDecimal;
    mul(n: QiqiMathInput): QiqiMathDecimal;
    div(n: QiqiMathInput): QiqiMathDecimal;
    abs(): QiqiMathDecimal;
    round(): QiqiMathDecimal;
    toDP(decimalPlaces?: number, rounding?: number): QiqiMathDecimal;
    floor(): QiqiMathDecimal;
    ceil(): QiqiMathDecimal;
  }

  export interface QiqiMathApi {
    decimal(n: QiqiMathInput): QiqiMathDecimal;
    add(a: QiqiMathInput, b: QiqiMathInput): QiqiMathDecimal;
    sub(a: QiqiMathInput, b: QiqiMathInput): QiqiMathDecimal;
    mul(a: QiqiMathInput, b: QiqiMathInput): QiqiMathDecimal;
    div(a: QiqiMathInput, b: QiqiMathInput): QiqiMathDecimal;
    abs(n: QiqiMathInput): QiqiMathDecimal;
    round(n: QiqiMathInput): QiqiMathDecimal;
    floor(n: QiqiMathInput): QiqiMathDecimal;
    ceil(n: QiqiMathInput): QiqiMathDecimal;
    toDP(n: QiqiMathInput, decimalPlaces?: number, rounding?: number): QiqiMathDecimal;
    random(significantDigits?: number): QiqiMathDecimal;
  }

  export const math: Readonly<QiqiMathApi>;
  export const decimal: QiqiMathApi['decimal'];
  export const add: QiqiMathApi['add'];
  export const sub: QiqiMathApi['sub'];
  export const mul: QiqiMathApi['mul'];
  export const div: QiqiMathApi['div'];
  export const abs: QiqiMathApi['abs'];
  export const round: QiqiMathApi['round'];
  export const floor: QiqiMathApi['floor'];
  export const ceil: QiqiMathApi['ceil'];
  export const toDP: QiqiMathApi['toDP'];
  export const random: QiqiMathApi['random'];

  export default math;
}

declare module '@qiqi/http' {
  export type QiqiHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
  export type QiqiHttpResponseType = 'auto' | 'json' | 'text';

  export interface QiqiHttpRequestOptions {
    method?: QiqiHttpMethod | string;
    url: string;
    query?: Record<string, unknown>;
    headers?: Record<string, string>;
    body?: unknown;
    timeoutMs?: number;
    responseType?: QiqiHttpResponseType;
  }

  export interface QiqiHttpError {
    code: string;
    message: string;
  }

  export interface QiqiHttpResponse<T = unknown> {
    ok: boolean;
    statusCode?: number;
    statusText?: string;
    headers: Record<string, string>;
    data?: T;
    error?: QiqiHttpError;
    url: string;
    durationMs: number;
  }

  /**
   * 服务端外部请求 / 外部接口访问客户端（仅服务端函数 `functions/*.ts` 可用）。
   *
   * 使用约束：
   * - 外部 HTTP 白名单**不在 `app.manifest.json` 声明**，完全由管理员在智元对应应用的「配置」中按应用独立授权访问外部接口的精确域名或 IP（禁止 `*` 通配符、端口与路径）；
   * - 单次外部请求受默认 5s 超时、请求体 ≤1MB、响应体 ≤2MB、并发 ≤8 限制。
   */
  export interface QiqiHttpClient {
    request<T = unknown>(options: QiqiHttpRequestOptions): Promise<QiqiHttpResponse<T>>;
    get<T = unknown>(
      url: string,
      options?: Omit<QiqiHttpRequestOptions, 'url' | 'method' | 'body'>,
    ): Promise<QiqiHttpResponse<T>>;
    post<T = unknown>(
      url: string,
      body?: unknown,
      options?: Omit<QiqiHttpRequestOptions, 'url' | 'method' | 'body'>,
    ): Promise<QiqiHttpResponse<T>>;
    put<T = unknown>(
      url: string,
      body?: unknown,
      options?: Omit<QiqiHttpRequestOptions, 'url' | 'method' | 'body'>,
    ): Promise<QiqiHttpResponse<T>>;
    patch<T = unknown>(
      url: string,
      body?: unknown,
      options?: Omit<QiqiHttpRequestOptions, 'url' | 'method' | 'body'>,
    ): Promise<QiqiHttpResponse<T>>;
    delete<T = unknown>(
      url: string,
      options?: Omit<QiqiHttpRequestOptions, 'url' | 'method' | 'body'>,
    ): Promise<QiqiHttpResponse<T>>;
    head<T = unknown>(
      url: string,
      options?: Omit<QiqiHttpRequestOptions, 'url' | 'method' | 'body'>,
    ): Promise<QiqiHttpResponse<T>>;
  }

  const http: Readonly<QiqiHttpClient>;
  export default http;
}

declare module '@qiqi/env' {
  /**
   * 应用运行期环境变量与密钥读取接口（仅服务端函数 `functions/*.ts` 可读，前端页面不可访问）。
   *
   * 使用约束：
   * - 须先在 `app.manifest.json` 的 `env` 中声明对应 `key`（`type` 为 `'config'` 或 `'secret'`），再由管理员在智元对应应用的「配置」中填写生效值；
   * - 仅允许读取当前应用已声明的变量，未声明或未配置时返回 `undefined`；
   * - `type: 'secret'` 的密钥变量严禁在 `app.manifest.json` 中填写 `defaultValue`，严禁将其值打印到日志或返回给前端。
   */
  export interface QiqiEnvApi {
    /**
     * 读取当前应用在智元「配置」中生效的环境变量值（仅服务端可读；须先在 `app.manifest.json` 的 `env` 中声明）。
     * 未声明或未配置时返回 `undefined`。
     */
    get(key: string): string | undefined;
  }

  /**
   * 读取当前应用在智元「配置」中生效的环境变量值（仅服务端可读；须先在 `app.manifest.json` 的 `env` 中声明）。
   * 未声明或未配置时返回 `undefined`。
   */
  export const get: QiqiEnvApi['get'];

  const env: Readonly<QiqiEnvApi>;
  export default env;
}

// ---- JSF 沙箱全局函数与只读上下文（ExtApp 强制 asUser 身份执行；仅提供 query/create/update/remove/change/graphql/fetchSerialNumbers 与只读 userContext，不支持 asAdmin/restapi/batch/emailTo） ----

/**
 * 服务端 SDK 统一 `RestResponse` 信封结构（非裸数组/裸对象）。
 * 调用后必须先判断 `res?.status === 'success'` 再安全读取 `res.data`；失败时读取 `res?.message`。
 */
interface JsfRestResponse<T = any> {
  status: 'success' | 'error' | 'warning' | string;
  code: string;
  message: string;
  description?: string | null;
  data: T;
  args?: unknown;
}

type JsfHeaderInput =
  | Map<string, string>
  | Array<[string, string]>
  | Record<string, string>
  | null
  | undefined;

interface JsfSortItem {
  name: string;
  isDesending?: boolean;
}

/**
 * `create()` / `update()` 对象式写单入参。
 *
 * 写单避坑约束：
 * - 默认模式（未启用 `usingOpenApi`）下，日期/时间字段必须传**毫秒时间戳（`number`）**，不可直接传日期字符串；
 * - 创建单据（BILL）须显式传 `billTypeId`、`businessTypeId`、`billStatus`（如 `'BillStatus.draft'`）及多组织场景下的 `createdOrgId`（优先通过 `query('BillType', ...)` 动态查询，避免硬编码 ID）；
 * - 返回 `RestResponse` 信封（`JsfRestResponse<T>`），须先判 `res?.status === 'success'` 再取 `res.data`；
 * - 强制以当前登录用户身份执行，不支持 `asAdmin`、`restapi`、`batch`、`emailTo`。
 */
interface JsfCreateUpdateParams {
  objectType: string;
  /** 业务字段数据：默认模式下日期/时间字段必须传毫秒时间戳（`number`）；创建单据（BILL）须显式传 `billTypeId`、`businessTypeId`、`billStatus`（如 `'BillStatus.draft'`）及多组织下的 `createdOrgId`。 */
  data: Record<string, unknown>;
  /** @deprecated ExtApp 服务端函数强制 asUser 执行，不支持 `asAdmin` 提权（禁止传 `true`）。 */
  asAdmin?: boolean;
  headers?: JsfHeaderInput;
  usingOpenApi?: boolean;
}

interface JsfFetchSerialNumberParams {
  key: string;
  size?: number;
}

interface JsfUserContext {
  readonly tenantId: string;
  readonly userId: string;
  readonly orgId?: string;
  readonly roleId?: string;
  readonly businessDate?: string;
  readonly langId?: string;
  readonly departmentId?: string;
  readonly currentOrgId?: string;
  readonly currentRoleId?: string;
  readonly requestId?: string;
  readonly rootRequestId?: string;
}

declare const userContext: Readonly<JsfUserContext>;

/**
 * 服务端函数全局 `qiqi.env` 接口（仅服务端可读，须先在 `app.manifest.json` 的 `env` 中声明对应 `key`，再由管理员在智元对应应用的「配置」中填写）。
 */
interface JsfQiqiEnvApi {
  /**
   * 读取当前应用在智元「配置」中生效的环境变量值（仅服务端可读；须先在 `app.manifest.json` 的 `env` 中声明）。
   * 未声明或未配置时返回 `undefined`；`type: 'secret'` 密钥值严禁输出到日志或返回给前端。
   */
  get(key: string): string | undefined;
}

interface JsfQiqiGlobal {
  readonly util: typeof import('@qiqi/util').default;
  readonly math: typeof import('@qiqi/math').default;
  readonly dayjs: typeof import('@qiqi/dayjs').default;
  /**
   * 服务端外部请求 / 外部接口访问入口（外部 HTTP 白名单不在 `app.manifest.json` 声明，由管理员在智元对应应用的「配置」中按应用独立授权）。
   */
  readonly http: typeof import('@qiqi/http').default;
  /**
   * 应用运行期环境变量读取入口（仅服务端可读，须先在 `app.manifest.json` 的 `env` 中声明并由管理员在智元「配置」中填写）。
   */
  readonly env: Readonly<JsfQiqiEnvApi>;
}

/**
 * JSF 沙箱全局 `qiqi` 预置对象（等价于对应 `@qiqi/*` 预置模块的默认导出；`qiqi.env` 仅服务端可读）。
 */
declare const qiqi: Readonly<JsfQiqiGlobal>;

/**
 * 按条件查询业务实体（如 `query('BillType', ['id', 'name', 'businessTypeId'], ...)`）。
 *
 * 注意：
 * - 返回 `RestResponse` 信封（`JsfRestResponse<T>`）而非裸数组，必须先判 `res?.status === 'success'` 再安全取 `res.data`；
 * - 强制以当前登录用户身份执行，不支持 `asAdmin`、`restapi`、`batch`、`emailTo`。
 */
declare function query<T = any[]>(
  objectType: string,
  fields: string[],
  criteriaStr?: string,
  sorts?: JsfSortItem[] | Record<string, unknown>,
  offset?: number,
  limit?: number,
  asAdmin?: boolean,
  headers?: JsfHeaderInput,
): Promise<JsfRestResponse<T>>;

/**
 * 新增业务实体或单据记录（对象式入参）。
 *
 * 写单避坑约束：
 * - 默认模式下日期/时间字段必须传**毫秒时间戳（`number`）**，不可直接传日期字符串；
 * - 创建单据（BILL）须显式传 `billTypeId`、`businessTypeId`、`billStatus`（如 `'BillStatus.draft'`）及多组织场景下的 `createdOrgId`（优先通过 `query('BillType', ...)` 动态查询，避免硬编码 ID）；
 * - 返回 `RestResponse` 信封（`JsfRestResponse<T>`），必须先判 `res?.status === 'success'` 再安全取 `res.data`；
 * - 强制以当前登录用户身份执行，不支持 `asAdmin`、`restapi`、`batch`、`emailTo`。
 */
declare function create<T = any>(params: JsfCreateUpdateParams): Promise<JsfRestResponse<T>>;
/**
 * 新增业务实体或单据记录（位置参数形式）。
 *
 * 写单避坑约束：
 * - 默认模式下日期/时间字段必须传**毫秒时间戳（`number`）**，不可直接传日期字符串；
 * - 创建单据（BILL）须显式传 `billTypeId`、`businessTypeId`、`billStatus`（如 `'BillStatus.draft'`）及多组织场景下的 `createdOrgId`（优先通过 `query('BillType', ...)` 动态查询，避免硬编码 ID）；
 * - 返回 `RestResponse` 信封（`JsfRestResponse<T>`），必须先判 `res?.status === 'success'` 再安全取 `res.data`；
 * - 强制以当前登录用户身份执行，不支持 `asAdmin`、`restapi`、`batch`、`emailTo`。
 */
declare function create<T = any>(
  objectType: string,
  data: Record<string, unknown>,
  asAdmin?: boolean,
  headers?: JsfHeaderInput,
  usingOpenApi?: boolean,
): Promise<JsfRestResponse<T>>;

/**
 * 更新业务实体或单据记录（对象式入参）。
 *
 * 写单避坑约束：
 * - 默认模式下日期/时间字段必须传**毫秒时间戳（`number`）**，不可直接传日期字符串；
 * - 更新单据须传主键 `id` 并遵循单据必填系统字段约束（`billTypeId`、`businessTypeId`、`billStatus`、多组织 `createdOrgId`）；
 * - 返回 `RestResponse` 信封（`JsfRestResponse<T>`），必须先判 `res?.status === 'success'` 再安全取 `res.data`；
 * - 强制以当前登录用户身份执行，不支持 `asAdmin`、`restapi`、`batch`、`emailTo`。
 */
declare function update<T = any>(params: JsfCreateUpdateParams): Promise<JsfRestResponse<T>>;
/**
 * 更新业务实体或单据记录（位置参数形式）。
 *
 * 写单避坑约束：
 * - 默认模式下日期/时间字段必须传**毫秒时间戳（`number`）**，不可直接传日期字符串；
 * - 更新单据须传主键 `id` 并遵循单据必填系统字段约束（`billTypeId`、`businessTypeId`、`billStatus`、多组织 `createdOrgId`）；
 * - 返回 `RestResponse` 信封（`JsfRestResponse<T>`），必须先判 `res?.status === 'success'` 再安全取 `res.data`；
 * - 强制以当前登录用户身份执行，不支持 `asAdmin`、`restapi`、`batch`、`emailTo`。
 */
declare function update<T = any>(
  objectType: string,
  data: Record<string, unknown>,
  asAdmin?: boolean,
  headers?: JsfHeaderInput,
  usingOpenApi?: boolean,
): Promise<JsfRestResponse<T>>;

declare function remove<T = any>(
  objectType: string,
  id: string,
  asAdmin?: boolean,
  headers?: JsfHeaderInput,
): Promise<JsfRestResponse<T>>;

declare function change<T = any>(
  objectType: string,
  data: Record<string, unknown>,
  headers?: JsfHeaderInput,
): Promise<JsfRestResponse<T>>;

declare function graphql<T = any>(
  gql: string,
  asAdmin?: boolean,
  headers?: JsfHeaderInput,
): Promise<JsfRestResponse<T>>;

declare function fetchSerialNumbers<T = string[]>(
  params: JsfFetchSerialNumberParams,
  asAdmin?: boolean,
  headers?: JsfHeaderInput,
): Promise<JsfRestResponse<T>>;
