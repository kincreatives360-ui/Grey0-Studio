import * as THREE from 'three';
import { buildCrystalCenterpiece, resolveCenterpieceFinish } from '@/lib/crystalGeometry';
import type { SceneState } from '@/store/useSceneStore';
import type { TrackRT3D } from './helpers';

export function disposeCenterpieceTrack(rt: TrackRT3D): void {
  if (rt.centerpieceDisposer) {
    try { rt.centerpieceDisposer(); } catch {}
    rt.centerpieceDisposer = undefined;
  }
  if (rt.centerpieceGroup) {
    rt.group.remove(rt.centerpieceGroup);
    rt.centerpieceGroup = undefined;
  }
  if (rt.gridMesh) {
    rt.group.remove(rt.gridMesh);
    rt.gridMesh.geometry.dispose();
    (rt.gridMesh.material as THREE.Material).dispose();
    rt.gridMesh = undefined;
  }
  rt.gridSig = undefined;
  rt.centerpieceGlassMesh = undefined;
  rt.centerpieceInnerMesh = undefined;
  rt.centerpieceGlassMat = undefined;
  rt.centerpieceSig = undefined;
}

export function syncBackdropGrid(rt: TrackRT3D, values: Record<string, any>, active: boolean): void {
  const enabled = Boolean(values.gridEnabled);
  if (!enabled || !active) {
    if (rt.gridMesh) {
      rt.group.remove(rt.gridMesh);
      rt.gridMesh.geometry.dispose();
      (rt.gridMesh.material as THREE.Material).dispose();
      rt.gridMesh = undefined;
      rt.gridSig = undefined;
    }
    return;
  }

  const radius = Math.max(400, Number(values.gridRadius ?? 2800));
  const height = Math.max(400, Number(values.gridHeight ?? 3600));
  const radialSegments = Math.max(8, Math.min(120, Math.round(Number(values.gridSegmentsV ?? 64))));
  const heightSegments = Math.max(2, Math.min(40, Math.round(Number(values.gridSegmentsH ?? 14))));
  const color = typeof values.gridColor === 'string' ? values.gridColor : '#000000';
  const opacity = Math.max(0, Math.min(1, Number(values.gridOpacity ?? 0.35)));
  const sig = `${radius}|${height}|${radialSegments}|${heightSegments}`;

  if (rt.gridSig !== sig) {
    if (rt.gridMesh) {
      rt.group.remove(rt.gridMesh);
      rt.gridMesh.geometry.dispose();
      (rt.gridMesh.material as THREE.Material).dispose();
    }
    rt.gridSig = sig;
    const cyl = new THREE.CylinderGeometry(radius, radius, height, radialSegments, heightSegments, true);
    const wire = new THREE.WireframeGeometry(cyl);
    cyl.dispose();
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(wire, mat);
    lines.renderOrder = -10;
    rt.gridMesh = lines;
    rt.group.add(lines);
  } else if (rt.gridMesh) {
    const mat = rt.gridMesh.material as THREE.LineBasicMaterial;
    mat.color.set(color);
    mat.opacity = opacity;
  }
}

export function syncCenterpieceTrack(
  rt: TrackRT3D,
  values: Record<string, any>,
  s: SceneState,
  time: { active: boolean; localFrame: number; localTotal: number },
  isAlive: () => boolean,
  onDirty?: () => void
): void {
  syncBackdropGrid(rt, values, time.active);

  const cp = values.centerpiece;
  if (!cp || cp === 'none' || !time.active) {
    if (rt.centerpieceGroup) {
      rt.group.remove(rt.centerpieceGroup);
      rt.centerpieceDisposer?.();
      rt.centerpieceGroup = undefined;
      rt.centerpieceDisposer = undefined;
      rt.centerpieceGlassMesh = undefined;
      rt.centerpieceInnerMesh = undefined;
      rt.centerpieceGlassMat = undefined;
      rt.centerpieceSig = undefined;
    }
    return;
  }

  const logoUrl = values.logoFile || (cp === 'logo-crystal' ? s.logo.url : null);
  const glbUrl = typeof values.glbFile === 'string' && values.glbFile ? values.glbFile : null;
  const shape = (cp === 'chrome-rose' || cp === 'chrome-asterisk' || cp === 'chrome-sphere' || cp === 'custom-glb')
    ? cp
    : (values.crystalShape ?? 'auto');
  const size = Number(values.crystalSize ?? 130);
  const thickness = Number(values.crystalThickness ?? 26);
  const isChromePreset = shape === 'chrome-rose' || shape === 'chrome-asterisk' || shape === 'chrome-sphere' || shape === 'custom-glb';
  const wireframe = Boolean(values.crystalWireframe);
  const useTint = cp === 'logo-crystal'
    ? Boolean(values.crystalLogoTint)
    : (values.crystalUseTint !== undefined ? Boolean(values.crystalUseTint) : true);
  const showImage = values.crystalShowImage !== false;
  const hasImage = cp === 'logo-crystal' && Boolean(logoUrl) && showImage;
  const finish = (values.crystalFinish as string | undefined) ?? 'auto';
  const resolvedFinish = resolveCenterpieceFinish(finish, shape, hasImage);

  const metalness = finish === 'custom' ? Number(values.crystalMetalness ?? (isChromePreset ? 1.0 : 0.04)) : resolvedFinish.metalness;
  const roughness = finish === 'custom' ? Number(values.crystalRoughness ?? (isChromePreset ? 0.042 : 0.03)) : resolvedFinish.roughness;
  const clearcoat = finish === 'custom' ? Number(values.crystalClearcoat ?? (isChromePreset ? 0.95 : 1.0)) : resolvedFinish.clearcoat;
  const clearcoatRoughness = finish === 'custom' ? Number(values.crystalClearcoatRoughness ?? (isChromePreset ? 0.022 : 0.04)) : resolvedFinish.clearcoatRoughness;
  const ior = finish === 'custom' ? Number(values.crystalIor ?? (isChromePreset ? 2.333 : 1.68)) : resolvedFinish.ior;
  const dispersion = finish === 'custom' ? Number(values.crystalDispersion ?? (isChromePreset ? 0 : 0.9)) : resolvedFinish.dispersion;
  const envMapIntensity = finish === 'custom' ? Number(values.crystalEnvIntensity ?? (isChromePreset ? 2.35 : 1.5)) : resolvedFinish.envMapIntensity;
  const transmission = finish === 'custom'
    ? (values.crystalTransmission !== undefined ? Number(values.crystalTransmission) : (metalness > 0.35 ? 0 : 0.98))
    : resolvedFinish.transmission;
  const iridescence = finish === 'custom' ? 0 : resolvedFinish.iridescence;
  const iridescenceIOR = finish === 'custom' ? 1.3 : resolvedFinish.iridescenceIOR;

  const opacity = Math.max(0.02, Math.min(1, Number(values.crystalOpacity ?? 1)));
  const tint = typeof values.crystalTint === 'string'
    ? values.crystalTint
    : (isChromePreset ? '#98a3f8' : '#ffffff');
  const effectiveColor = useTint ? tint : (resolvedFinish.defaultColor && !hasImage ? resolvedFinish.defaultColor : '#ffffff');

  const sig = `${cp}|${shape}|${size}|${thickness}|${showImage}|${logoUrl ?? ''}|${glbUrl ?? ''}`;

  if (rt.centerpieceSig !== sig) {
    rt.centerpieceSig = sig;
    buildCrystalCenterpiece({
      logoUrl,
      glbUrl,
      shape,
      finish: finish as any,
      size,
      thickness,
      ior,
      dispersion,
      roughness,
      metalness,
      clearcoat,
      clearcoatRoughness,
      envMapIntensity,
      transmission,
      iridescence,
      iridescenceIOR,
      wireframe,
      tint: effectiveColor,
      useTint: true,
      opacity,
      showImage,
    }).then((result) => {
      if (!isAlive() || rt.centerpieceSig !== sig) {
        result.dispose();
        return;
      }
      if (rt.centerpieceGroup) {
        rt.group.remove(rt.centerpieceGroup);
        rt.centerpieceDisposer?.();
      }
      rt.centerpieceGroup = result.group;
      rt.centerpieceGlassMesh = result.glassMesh;
      rt.centerpieceInnerMesh = result.innerMesh;
      rt.centerpieceGlassMat = result.material;
      rt.centerpieceDisposer = result.dispose;

      result.group.position.set(0, Number(values.crystalOffsetY ?? 0), 0);
      result.group.renderOrder = 100;
      rt.group.add(result.group);
      onDirty?.();
    }).catch((err) => {
      console.warn('[Renderer3D] Error building centerpiece:', err);
    });
  }

  if (rt.centerpieceGroup) {
    const spinSpeed = Number(values.crystalSpinSpeed ?? 0.35);
    const wobble = Number(values.crystalWobble ?? (isChromePreset ? 0 : 1));
    const baseTiltX = (Number(values.crystalTiltX ?? 0) * Math.PI) / 180;
    const baseTiltZ = values.crystalTiltZ !== undefined
      ? (Number(values.crystalTiltZ) * Math.PI) / 180
      : (isChromePreset ? -0.2 : 0);
    const scalePulse = Number(values.crystalScalePulse ?? 0);
    const offsetY = Number(values.crystalOffsetY ?? 0);
    const phase = (time.localFrame / Math.max(1, time.localTotal)) * Math.PI * 2;
    const spinAngle = phase * spinSpeed;

    rt.centerpieceGroup.position.set(0, offsetY, 0);
    rt.centerpieceGroup.rotation.y = spinAngle;
    rt.centerpieceGroup.rotation.x = baseTiltX + Math.sin(spinAngle * 0.7) * 0.12 * wobble;
    rt.centerpieceGroup.rotation.z = baseTiltZ + Math.cos(spinAngle * 0.5) * 0.08 * wobble;
    const pulseScale = 1 + Math.sin(phase) * scalePulse;
    rt.centerpieceGroup.scale.setScalar(pulseScale);

    if (rt.centerpieceGlassMat) {
      const mat = rt.centerpieceGlassMat;
      mat.color.set(effectiveColor);
      mat.attenuationColor.set(effectiveColor);
      mat.metalness = metalness;
      mat.roughness = roughness;
      mat.clearcoat = clearcoat;
      mat.clearcoatRoughness = clearcoatRoughness;
      mat.ior = ior;
      mat.dispersion = transmission > 0.01 ? dispersion : 0;
      mat.envMapIntensity = envMapIntensity;
      mat.iridescence = iridescence;
      mat.iridescenceIOR = iridescenceIOR;
      mat.transmission = transmission;
      mat.opacity = opacity;
      const isTransparent = transmission > 0.01 || opacity < 0.99;
      mat.transparent = isTransparent;
      mat.depthWrite = !isTransparent;
      mat.wireframe = wireframe;
    }
  }
}
