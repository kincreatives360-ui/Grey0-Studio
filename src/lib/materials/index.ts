export type {
  CardMaterialId,
  BackfaceMode,
  CardMaterialConfig,
  CardMaterialUniformContext,
  CardMaterialDef,
} from './types';
export {
  CARD_MATERIAL_OPTIONS,
  BACKFACE_MATERIAL_OPTIONS,
  BACK_MATERIAL_VALUES,
  BACK_MATERIAL_LABELS,
} from './types';
export {
  isCardMaterialId,
  getCardMaterialDef,
  getSubdividedCardGeometry,
  createCardShaderMaterial,
  updateCardShaderUniforms,
  updateLiquidGlassUniforms,
  createLiquidGlassUniforms,
  resolveBackfaceMaterial,
} from './registry';
export {
  DEFAULT_CUSTOM_GLSL,
  listCustomMaterials,
  saveCustomMaterial,
  deleteCustomMaterial,
  buildCustomFragmentShader,
  createCustomShaderMaterial,
  type CustomMaterialPreset,
} from './customShader';
