import * as THREE from 'three';
import { HardwareResources } from './resources';

interface DerivedPhotoMaps {
  normal: Uint8Array;
  roughness: Uint8Array;
  metalness: Uint8Array;
  luminance: Float32Array;
}

const derivedPhotoCache = new Map<string, { maps: DerivedPhotoMaps; width: number; height: number }>();

/** Pure pixel transform, shared by the browser loader and the material regression tests.
 * This is a conservative luminance estimate of finish, not material segmentation.
 * Data maps stay linear; only the unmodified manufacturer image is sRGB.
 */
export function derivePhotoMaps(pixels: Uint8ClampedArray, width: number, height: number): DerivedPhotoMaps {
  const count = width * height;
  const luminance = new Float32Array(count);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    luminance[i] = (pixels[p] * 0.2126 + pixels[p + 1] * 0.7152 + pixels[p + 2] * 0.0722) / 255;
  }
  const normal = new Uint8Array(count * 4);
  const roughness = new Uint8Array(normal.length);
  const metalness = new Uint8Array(normal.length);
  const maxX = width - 1;
  const maxY = height - 1;
  for (let y = 0; y < height; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y < maxY ? y + 1 : maxY;
    const rowM1 = ym1 * width;
    const row0 = y * width;
    const rowP1 = yp1 * width;
    for (let x = 0; x < width; x++) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x < maxX ? x + 1 : maxX;
      const idx = row0 + x;
      const i = idx * 4;
      const l = luminance[idx];
      const tl = luminance[rowM1 + xm1], tc = luminance[rowM1 + x], tr = luminance[rowM1 + xp1];
      const ml = luminance[row0 + xm1], mr = luminance[row0 + xp1];
      const bl = luminance[rowP1 + xm1], bc = luminance[rowP1 + x], br = luminance[rowP1 + xp1];
      const gx = tr + 2 * mr + br - tl - 2 * ml - bl;
      const gy = bl + 2 * bc + br - tl - 2 * tc - tr;
      const length = Math.hypot(gx * 0.65, gy * 0.65, 1);
      normal[i] = Math.round(127.5 * (1 - gx * 0.65 / length));
      // Canvas Y points down, tangent-space Y points up.
      normal[i + 1] = Math.round(127.5 * (1 + gy * 0.65 / length));
      normal[i + 2] = Math.round(127.5 * (1 + 1 / length));
      normal[i + 3] = 255;
      const rPx = pixels[i], gPx = pixels[i + 1], bPx = pixels[i + 2];
      const maxC = rPx > gPx ? (rPx > bPx ? rPx : bPx) : (gPx > bPx ? gPx : bPx);
      const minC = rPx < gPx ? (rPx < bPx ? rPx : bPx) : (gPx < bPx ? gPx : bPx);
      const saturation = (maxC - minC) / 255;
      const metal = THREE.MathUtils.smoothstep(l, 0.13, 0.73) * (1 - saturation * 0.85);
      const rVal = Math.round(THREE.MathUtils.lerp(0.94, 0.27, metal) * 255);
      const mVal = Math.round(THREE.MathUtils.lerp(0.08, 0.81, metal) * 255);
      roughness[i] = roughness[i + 1] = roughness[i + 2] = rVal;
      metalness[i] = metalness[i + 1] = metalness[i + 2] = mVal;
      roughness[i + 3] = metalness[i + 3] = 255;
    }
  }
  return { normal, roughness, metalness, luminance };
}

export function photoMaterial(url: string, resources: HardwareResources): THREE.MeshPhysicalMaterial {
  const material = resources.physicalMaterial({ color: '#ffffff', roughness: 1, metalness: 1,
    clearcoat: 0.12, clearcoatRoughness: 0.42, envMapIntensity: 1.15,
    normalScale: new THREE.Vector2(0.32, 0.32) });
  material.name = `photographic PBR: ${url}`;
  material.userData.photoUrl = url;
  // jsdom has an Image constructor but cannot decode pixels or provide a canvas.
  if (typeof window === 'undefined' || !window.WebGLRenderingContext) return material;
  const map = resources.texture(`photo:${url}`, () => new THREE.TextureLoader().load(url, texture => {
    if (resources.disposed) return;
    try {
      let cached = derivedPhotoCache.get(url);
      if (!cached) {
        const canvas = document.createElement('canvas');
        canvas.width = texture.image.width; canvas.height = texture.image.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(texture.image, 0, 0);
        const maps = derivePhotoMaps(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        cached = { maps, width: canvas.width, height: canvas.height };
        derivedPhotoCache.set(url, cached);
      }
      const { maps, width: imgW, height: imgH } = cached;
      const dataMap = (name: 'normal' | 'roughness' | 'metalness') => resources.texture(`photo:${url}:${name}`, () => {
        const data = new THREE.DataTexture(maps[name], imgW, imgH);
        // DataTexture defaults differ from TextureLoader: match the source's orientation.
        data.flipY = true; data.anisotropy = 4; data.magFilter = THREE.LinearFilter;
        data.minFilter = THREE.LinearMipmapLinearFilter; data.generateMipmaps = true;
        data.needsUpdate = true; return data;
      });
      material.normalMap = dataMap('normal'); material.roughnessMap = dataMap('roughness');
      material.metalnessMap = dataMap('metalness');
      material.userData.applyRelief?.(maps.luminance, imgW, imgH);
      material.userData.pbrReady = true; material.needsUpdate = true;
      // A live viewer can invalidate its cached shadows after asynchronous textures load.
      window.dispatchEvent(new Event('rack-photo-ready'));
    } catch (error) {
      material.userData.photoError = String(error);
    }
  }, undefined, () => { material.userData.photoError = `Could not load ${url}`; }));
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  material.map = map;
  return material;
}
