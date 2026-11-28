export interface BuildingEnvironment {
  readonly name: string;
}

interface OpenBuild {
  environment: BuildingEnvironment;
  ended: Promise<void>;
  end(): void;
}

export class EnvironmentBuilds {
  readonly single: BuildingEnvironment = { name: 'build' };

  private readonly builds = new Map<string, OpenBuild>();

  async open(environment: BuildingEnvironment): Promise<boolean> {
    for (;;) {
      const open = this.builds.get(environment.name);
      if (open === undefined) break;
      await open.ended;
    }
    let end = () => {};
    const ended = new Promise<void>((settle) => {
      end = settle;
    });
    this.builds.set(environment.name, { environment, ended, end });
    return this.builds.size > 1;
  }

  end(environment: BuildingEnvironment): boolean {
    const open = this.builds.get(environment.name);
    if (open === undefined || open.environment !== environment) return false;
    this.builds.delete(environment.name);
    open.end();
    return this.builds.size === 0;
  }
}
