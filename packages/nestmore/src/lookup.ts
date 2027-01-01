import type { InjectionToken } from "@nestjs/common";

import { toInjectionToken } from "./token.ts";
import type { RequiredDependency, TokenValue } from "./token.ts";

type StrictOption = {
	/**
	 * Looks only in the module that the `ModuleRef` or application context belongs to.
	 * NestJS's default is `true` for a `ModuleRef` and `false` for an application context.
	 */
	strict?: boolean;
};

type LookupOptions = StrictOption & {
	/** Returns the values of every module that registers the token, and ignores `strict`. */
	each?: boolean;
};

type SingleOptions = StrictOption & { each?: false | undefined };

type EachOptions = StrictOption & { each: true };

// The parts of ModuleRef that nestmore calls. An application context has them too, and
// naming them here keeps @nestjs/core out of the peer dependencies. They are properties,
// because a method's parameters would also match a narrower `get`, such as a Map's.
type GetSource = {
	readonly get: (token: InjectionToken, options?: LookupOptions) => unknown;
};

type ContextId = { readonly id: number };

// NestJS awaits a factory's promise at startup, but a `useValue` promise only when it
// first injects it, so `get` can return either.
type StoredValue<D> = TokenValue<D> | Awaited<TokenValue<D>>;

// `resolve` is async, so a provider whose value is a promise resolves to its result.
type ResolvedValue<D> = Awaited<TokenValue<D>>;

type ResolveSource = {
	readonly resolve: (
		token: InjectionToken,
		contextId?: ContextId,
		options?: LookupOptions,
	) => Promise<unknown>;
};

/**
 * Calls `get` on a `ModuleRef` or an application context, and types the result
 * from the token.
 *
 * It takes a typed token, a class, or a config namespace. A plain string or
 * symbol provides `unknown`. NestJS does the lookup, so its defaults and errors
 * apply: it throws when it finds no provider, or a request-scoped or transient
 * one. Use {@link resolveFrom} for those.
 *
 * When the token's type is a promise, NestJS returns its result for a factory
 * provider. For `useValue`, it returns the promise until it has injected the
 * value somewhere. {@link resolveFrom} always gives the result.
 *
 * @example
 * ```ts
 * const db = getFrom(moduleRef, DB);
 * const config = getFrom(moduleRef, dbConfig, { strict: false });
 * const plugins = getFrom(moduleRef, PLUGIN, { each: true }); // Plugin[]
 * ```
 */
export function getFrom<D extends RequiredDependency>(
	source: GetSource,
	dependency: D,
	options?: SingleOptions,
): StoredValue<D>;
export function getFrom<D extends RequiredDependency>(
	source: GetSource,
	dependency: D,
	options: EachOptions,
): Array<StoredValue<D>>;
export function getFrom<D extends RequiredDependency>(
	source: GetSource,
	dependency: D,
	options?: LookupOptions,
): StoredValue<D> | Array<StoredValue<D>>;
export function getFrom(
	source: GetSource,
	dependency: RequiredDependency,
	options?: LookupOptions,
) {
	return source.get(toInjectionToken(dependency), options);
}

/**
 * Calls `resolve` on a `ModuleRef` or an application context, and types the
 * result from the token like {@link getFrom}.
 *
 * Calls that share a `contextId` object share their request-scoped instances.
 * Without one, NestJS creates a new context for each call.
 *
 * @example
 * ```ts
 * const contextId = ContextIdFactory.create();
 * const session = await resolveFrom(moduleRef, Session, contextId);
 * ```
 */
export function resolveFrom<D extends RequiredDependency>(
	source: ResolveSource,
	dependency: D,
	contextId?: ContextId,
	options?: SingleOptions,
): Promise<ResolvedValue<D>>;
export function resolveFrom<D extends RequiredDependency>(
	source: ResolveSource,
	dependency: D,
	contextId: ContextId | undefined,
	options: EachOptions,
): Promise<Array<ResolvedValue<D>>>;
export function resolveFrom<D extends RequiredDependency>(
	source: ResolveSource,
	dependency: D,
	contextId?: ContextId,
	options?: LookupOptions,
): Promise<ResolvedValue<D> | Array<ResolvedValue<D>>>;
export function resolveFrom(
	source: ResolveSource,
	dependency: RequiredDependency,
	contextId?: ContextId,
	options?: LookupOptions,
) {
	return source.resolve(toInjectionToken(dependency), contextId, options);
}
