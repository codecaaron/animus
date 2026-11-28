type KnownKeys<T> = keyof {
  [K in keyof T as string extends K ? never : K]: T[K];
};

export type StylingNames<Variants, States> = Extract<
  KnownKeys<Variants> | KnownKeys<States>,
  string
>;

type PickedProps<GroupRegistry, Key> = Key extends keyof GroupRegistry
  ? GroupRegistry[Key] extends readonly (infer Member)[]
    ? Extract<Member, string>
    : never
  : Extract<Key, string>;

export type AdmittedNames<GroupRegistry, ActiveGroups> = PickedProps<
  GroupRegistry,
  KnownKeys<ActiveGroups>
>;

export type SystemPicks<
  GroupRegistry,
  Picked extends PropertyKey,
  Names extends string,
> = {
  [K in Picked]: [Extract<PickedProps<GroupRegistry, K>, Names>] extends [never]
    ? true
    : K extends keyof GroupRegistry
      ? `"${K & string}" admits "${Extract<PickedProps<GroupRegistry, K>, Names>}", already a variant or state prop`
      : `"${K & string}" is already a variant or state prop`;
};

export type UnadmittedName<
  Name extends string,
  Admitted,
> = Name extends Admitted
  ? `"${Name}" is already an admitted system prop`
  : Name;

export type UnadmittedStates<Props, Admitted> = {
  [
    K in Extract<keyof Props, Admitted>
  ]: `"${K & string}" is already an admitted system prop`;
};
