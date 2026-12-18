// Portable character contract. Does not generate geometry or infer appearance.
export const RIG_VERSION='oneage-humanoid-v1';
export const REQUIRED_BONES=Object.freeze(['hips','spine','chest','neck','head','leftUpperArm','leftLowerArm','leftHand','rightUpperArm','rightLowerArm','rightHand','leftUpperLeg','leftLowerLeg','leftFoot','rightUpperLeg','rightLowerLeg','rightFoot']);
export function validateCharacterManifest(value){
 if(!value||value.schemaVersion!==1||value.rigVersion!==RIG_VERSION||value.format!=='glb')throw Error('Unsupported character format');
 if(typeof value.assetKey!=='string'||!/^characters\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.glb$/.test(value.assetKey))throw Error('Invalid private asset key');
 if(!Number.isSafeInteger(value.revision)||value.revision<1)throw Error('Invalid revision');
 if(!value.bones||typeof value.bones!=='object'||Array.isArray(value.bones))throw Error('Missing bone mapping');
 const names=REQUIRED_BONES.map(key=>value.bones[key]);
 if(names.some(name=>typeof name!=='string'||!name.trim()||name.length>128)||new Set(names).size!==names.length)throw Error('Invalid humanoid bone mapping');
 return {schemaVersion:1,rigVersion:RIG_VERSION,format:'glb',assetKey:value.assetKey,revision:value.revision,bones:Object.fromEntries(REQUIRED_BONES.map(key=>[key,value.bones[key]]))};
}
