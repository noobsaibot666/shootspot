import type { CharacterParams, LookTable } from '@shootspot/shared/gear';
import { Component, type RefObject } from 'react';
import type { CameraDevice, CameraPhotoOutput, CameraRef } from 'react-native-vision-camera';

interface Props {
  cameraRef: RefObject<CameraRef | null>;
  device: CameraDevice;
  outputs: CameraPhotoOutput[];
  active: boolean;
  zoom: number;
  exposure: number;
  table: LookTable | null;
  strength: number;
  character: CharacterParams | null;
  frame: { x: number; y: number };
  sideways: boolean;
  size: { width: number; height: number };
  onStarted(): void;
  onError(): void;
  /** The graphics part could not start: show the plain image instead. */
  onFailed(): void;
}

/** Loads the Skia camera only while a look or lens character is on, and steps aside if it fails. */
export class LiveLook extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailed();
  }
  render() {
    if (this.state.failed) return null;
    const { LookCamera } = require('./look-camera') as typeof import('./look-camera');
    const { cameraRef, onFailed: _, ...rest } = this.props;
    // Both camera refs offer focusTo(point), the only thing the viewfinder uses.
    return <LookCamera {...rest} cameraRef={cameraRef as never} />;
  }
}
