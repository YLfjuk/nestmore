import type {
	ClassProvider,
	ExistingProvider,
	FactoryProvider,
	InjectionToken,
	Scope,
	Type,
	ValueProvider,
} from "@nestjs/common";

import {
	type Dependency,
	type TokenValue,
	type TokenValues,
	toFactoryDependency,
} from "./token.ts";

/** Options shared by factory and class providers. */
export interface ProviderScope {
	readonly scope?: Scope;
	readonly durable?: boolean;
}

/** The options of a factory provider for a token whose value type is `T`. */
export interface FactorySpec<T, I extends ReadonlyArray<Dependency>> extends ProviderScope {
	/** The dependencies NestJS passes to `useFactory`, in order. */
	readonly inject?: I;
	readonly useFactory: (...dependencies: TokenValues<I>) => T | Promise<T>;
}

/** The options of a value provider for a token whose value type is `T`. */
export interface ValueSpec<T> {
	readonly useValue: T;
}

/** The options of a class provider for a token whose value type is `T`. */
export interface ClassSpec<T> extends ProviderScope {
	readonly useClass: Type<T>;
}

/** The options of a provider that reuses the value of another token. */
export interface ExistingSpec<E extends InjectionToken> {
	readonly useExisting: E;
}

/**
 * Builds a provider for a token and checks the value it supplies against the
 * token's type.
 *
 * The result is an ordinary NestJS provider, so it can be listed in a module's
 * `providers` next to providers written by hand.
 *
 * @example
 * ```ts
 * const DB = token<Database>()("DB");
 *
 * const dbProvider = provide(DB, {
 *   inject: [DB_URL, Logger, optional(Metrics)],
 *   useFactory: (url, logger, metrics) => connect(url, { logger, metrics }),
 * });
 * ```
 */
export function provide<const K extends InjectionToken>(
	token: K,
	spec: ValueSpec<TokenValue<K>>,
): ValueProvider<TokenValue<K>> & { readonly provide: K };
export function provide<const K extends InjectionToken>(
	token: K,
	spec: ClassSpec<TokenValue<K>>,
): ClassProvider<TokenValue<K>> & { readonly provide: K };
export function provide<const K extends InjectionToken, const E extends InjectionToken>(
	token: K,
	spec: ExistingSpec<E> & (TokenValue<E> extends TokenValue<K> ? unknown : never),
): ExistingProvider<TokenValue<K>> & { readonly provide: K };
export function provide<
	const K extends InjectionToken,
	const I extends ReadonlyArray<Dependency> = readonly [],
>(
	token: K,
	spec: FactorySpec<TokenValue<K>, I>,
): FactoryProvider<TokenValue<K>> & { readonly provide: K };
export function provide(token: InjectionToken, spec: object) {
	if ("useFactory" in spec && "inject" in spec && Array.isArray(spec.inject)) {
		return {
			...spec,
			provide: token,
			inject: (spec.inject as ReadonlyArray<Dependency>).map(toFactoryDependency),
		};
	}

	return { ...spec, provide: token };
}
