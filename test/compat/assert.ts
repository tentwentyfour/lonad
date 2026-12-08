export type Equal<Actual, Expected> = (<Probe>() => Probe extends Actual ? Probe : Probe) extends (<Probe>() => Probe extends Expected ? Probe : Probe)
  ? true
  : false;

export type Expect<Check extends true> = Check;
