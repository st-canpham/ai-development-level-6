// @goongmaps/goong-js ships no type definitions; it is a mapbox-gl fork.
// Keep this minimal and extend it when a feature needs more of the API.
declare module '@goongmaps/goong-js' {
  interface GoongMapOptions {
    container: HTMLElement | string;
    style: string;
    center: [number, number];
    zoom: number;
  }

  export class Map {
    constructor(options: GoongMapOptions);
    on(event: 'load' | 'error', listener: () => void): this;
    remove(): void;
  }

  const goongjs: {
    accessToken: string;
    Map: typeof Map;
  };
  export default goongjs;
}
