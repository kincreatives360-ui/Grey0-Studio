export type {
  StudioLayerKind,
  StudioBackfaceMode,
  StudioCameraMode,
  StudioLightingPreset,
  StudioMorphStyle,
  StudioShapeKind,
  StudioMaskKind,
  StudioTransform3D,
  StudioDisplacement,
  StudioMaskConfig,
  StudioCardOverride,
  StudioTextConfig,
  StudioShapeConfig,
  StudioLayer,
  StudioFrame,
  StudioCameraRig,
  StudioLightingRig,
  StudioShot,
  StudioMorphBridge,
  StudioComposition,
} from './types';

export {
  nextStudioId,
  createStudioTransform,
  createStudioCamera,
  createStudioLighting,
  createStudioFrame,
  createStudioLayer,
  createStudioShot,
  createMorphBridge,
  createStudioComposition,
} from './defaults';

export {
  deconstructTemplateToShotFrame,
  type DeconstructedTemplateResult,
} from './templateDeconstructor';

export {
  effectiveShotDuration,
  resolveCompositionTimeline,
  resolveCompositionFrame,
  interpolateMorphPose,
  interpolateMorphCamera,
  evalMorphEasing,
  type SequenceSegment,
  type CompositionTimeline,
  type ResolvedCompositionFrame,
} from './shotSequencer';

export {
  evaluateLayerTransformAtFrame,
  evaluateLayerDisplacementAtFrame,
  evaluateShotCameraAtFrame,
  evaluateStudioProp,
  STUDIO_KEYFRAME_PROPS,
  type StudioKeyframeProp,
} from './studioKeyframes';

export {
  listStudioMacros,
  saveLayerAsMacro,
  deleteStudioMacro,
  instantiateMacroAsLayer,
  type StudioMacro,
} from './macroLibrary';

export {
  serializeGrey0Archive,
  buildGrey0ArchiveJson,
  parseGrey0Archive,
  hydrateArchiveExtras,
  downloadGrey0Archive,
  type Grey0EmbeddedAsset,
  type Grey0ProjectArchive,
} from './projectArchive';

export {
  PROXY_MAX_EDGE,
  PROXY_SIZE_THRESHOLD_BYTES,
  PROXY_DIM_THRESHOLD_PX,
  shouldGenerateVideoProxy,
  computeProxyDimensions,
  getCachedVideoProxy,
  ensureVideoProxy,
  clearVideoProxies,
  type VideoProxyEntry,
} from './videoProxy';

export {
  STUDIO_ASPECT_PRESETS,
  getAspectPreset,
  createBatchRenderJobs,
  revokeJobOutputs,
  type StudioExportAspectId,
  type StudioExportFormat,
  type StudioExportScope,
  type RenderJobStatus,
  type AspectPreset,
  type RenderQueueJob,
} from './renderQueue';
