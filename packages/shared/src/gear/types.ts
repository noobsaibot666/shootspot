/** A recording format: the sensor area it uses, in millimetres. */
export interface CameraFormat {
  /** Name as the source gives it, e.g. "4.6K 3:2 Open Gate". */
  n: string;
  w: number;
  h: number;
  /** Set when only the sensor size is known: a cropped recording mode would frame tighter. */
  a?: 1;
}

export interface GearCamera {
  /** Brand. */
  b: string;
  /** Model. */
  m: string;
  /** Which dataset it came from (see credits.ts); absent for our own generic formats. */
  s?: 'openspecs' | 'ember' | 'holmes';
  f: CameraFormat[];
}

export interface LensSeries {
  id: string;
  b: string;
  n: string;
  /** Anamorphic squeeze; 1 (spherical) when absent. */
  squeeze?: number;
  mm?: number[];
  zoom?: [number, number][];
  src?: string;
}
