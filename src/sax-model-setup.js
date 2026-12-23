import * as THREE from 'three';

async function labelAndPrepareSax() {
  const mapper = window.__mapper;
  const root = mapper?.root;
  if (!root || root.userData.__saxPrepared || root.userData.__saxPreparing) return false;
  root.userData.__saxPreparing = true;

  try {
    root.traverse((object) => {
      if (!object.isMesh) return;
      const sourceName = object.userData.sourceName ?? object.userData.partName ?? object.name;
      object.userData.sourceName = sourceName;
      if (object.userData.displayName) object.name = object.userData.displayName;

      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        // The mouthpiece is hollow; render its inner faces too. The bore lining only faces inwards.
        material.side = object.userData.oneSided ? THREE.FrontSide : THREE.DoubleSide;
        material.needsUpdate = true;
      }
    });

    root.userData.__saxPrepared = true;
    mapper._buildPartsList();
    console.info('Prepared sax model');
    return true;
  } finally {
    root.userData.__saxPreparing = false;
  }
}

function tryPrepare() {
  labelAndPrepareSax().catch((error) => console.error('Sax model setup failed:', error));
}

const viewport = document.getElementById('viewport');
const observer = new MutationObserver(tryPrepare);
if (viewport) observer.observe(viewport, { childList: true, subtree: true });
tryPrepare();
