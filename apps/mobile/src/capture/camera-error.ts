/**
 * Android answers a zoom or brightness set while the camera is still starting with an error.
 * Both are applied again once it runs, so nothing is wrong and nobody needs to hear about it.
 */
export const tooEarly = (e: unknown) =>
  /OperationCanceled|Camera is not active/.test(String(e instanceof Error ? e.message : e));
