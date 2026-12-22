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
	type ConfigNamespace,
	type Dependency,
	type TokenValue,
	type TokenValues,
	toFactoryDependency,
	toInjectionToken,
	type ValueBrand,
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

/** The options of a provider for a token of type `T` that reuses the value of the token `E`. */
export interface ExistingSpec<T, E extends InjectionToken> {
	readonly useExisting: E & (TokenValue<E> extends T ? unknown : ValueBrand<T>);
}

type SpecKey =
	| "useFactory"
	| "useValue"
	| "useClass"
	| "useExisting"
	| "inject"
	| keyof ProviderScope;

/** Forbids the options of the other kinds of provider. */
type Only<S> = S & { readonly [P in Exclude<SpecKey, keyof S>]?: never };

/** The options of any provider for a token whose value type is `T`. */
export type ProviderSpec<
	T,
	I extends ReadonlyArray<Dependency>,
	E extends InjectionToken = InjectionToken,
> = Only<FactorySpec<T, I>> | Only<ValueSpec<T>> | Only<ClassSpec<T>> | Only<ExistingSpec<T, E>>;

/** The NestJS provider type that matches the option names `N`. */
type ProviderOf<T, N> = "useFactory" extends N
	? FactoryProvider<T>
	: "useClass" extends N
		? ClassProvider<T>
		: "useExisting" extends N
			? ExistingProvider<T>
			: ValueProvider<T>;

/** The key NestJS sees for a token or config namespace. */
type KeyOf<K> = K extends ConfigNamespace ? K["KEY"] : K;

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
export function provide<
	const K extends InjectionToken,
	// The names of the given options. They select the return type, and one signature
	// for every kind of provider keeps type errors specific.
	const N extends SpecKey,
	const I extends ReadonlyArray<Dependency> = readonly [],
	const E extends InjectionToken = InjectionToken,
>(
	token: K,
	spec: ProviderSpec<TokenValue<K>, I, E> & { readonly [P in N]?: unknown },
): ProviderOf<TokenValue<K>, N> & { readonly provide: KeyOf<K> };
export function provide(
	token: InjectionToken,
	spec: { readonly inject?: unknown; readonly useExisting?: InjectionToken },
) {
	const key = toInjectionToken(token);

	if ("useFactory" in spec && "inject" in spec && Array.isArray(spec.inject)) {
		return {
			...spec,
			provide: key,
			inject: (spec.inject as ReadonlyArray<Dependency>).map(toFactoryDependency),
		};
	}

	if (spec.useExisting !== undefined) {
		return { ...spec, provide: key, useExisting: toInjectionToken(spec.useExisting) };
	}

	return { ...spec, provide: key };
}
