/**
 * Décodeur KTX2 Basis embarqué dans le build local : aucun téléchargement réseau.
 * Ce module n’est chargé que si un GLB utilise KHR_texture_basisu.
 */
import { dataUrlToArrayBuffer } from '../../lib/model-viewer';
import basisWrapper from 'three/examples/jsm/libs/basis/basis_transcoder.js?raw';
import basisWasmUrl from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?inline';

const KTX2_MAX_BYTES = 8 * 1024 * 1024;

const CRAFT_INVOKER_DYNAMIC = 'let[args,invokerFnBody]=createJsInvoker(argTypes,isClassMethodFunc,returns,isAsync);args.push(invokerFnBody);var invokerFn=newFunc(Function,args)(...closureArgs);return createNamedFunction(humanName,invokerFn)';
const CRAFT_INVOKER_STATIC = 'var invokerFn=nexusMakeInvoker(humanName,argTypes,isClassMethodFunc,returns,needsDestructorStack,closureArgs);return createNamedFunction(humanName,invokerFn)';
const EMVAL_DYNAMIC = 'var invokerFunction=newFunc(Function,params)(...args);';
const EMVAL_STATIC = 'var invokerFunction=nexusMakeEmvalCaller(types,retType,kind,emval_returnValue);';

const STATIC_INVOKER_HELPERS = `
function nexusMakeInvoker(humanName, argTypes, isClassMethodFunc, returns, needsDestructorStack, closureArgs) {
  var invoker = closureArgs[2];
  var fn = closureArgs[3];
  var runDestructors = closureArgs[4];
  var retType = closureArgs[5];
  var classParam = closureArgs[6];
  var argCount = argTypes.length - 2;
  var wiredTypes = closureArgs.slice(7, 7 + argCount);
  var destructorFns = closureArgs.slice(7 + argCount);
  return function () {
    if (arguments.length !== argCount) {
      closureArgs[1]('function ' + humanName + ' called with ' + arguments.length + ' arguments, expected ' + argCount);
    }
    var destructors = needsDestructorStack ? [] : null;
    var thisWired;
    if (isClassMethodFunc) thisWired = classParam['toWireType'](destructors, this);
    var wired = [];
    var i;
    for (i = 0; i < argCount; ++i) wired.push(wiredTypes[i]['toWireType'](destructors, arguments[i]));
    var callArgs = isClassMethodFunc ? [thisWired].concat(wired) : wired;
    var rv = invoker.apply(null, [fn].concat(callArgs));
    if (needsDestructorStack) {
      runDestructors(destructors);
    } else {
      var di = 0;
      if (isClassMethodFunc && argTypes[1].destructorFunction !== null) destructorFns[di++](thisWired);
      for (i = 2; i < argTypes.length; ++i) {
        if (argTypes[i].destructorFunction !== null) destructorFns[di++](wired[i - 2]);
      }
    }
    return returns ? retType['fromWireType'](rv) : undefined;
  };
}
function nexusMakeEmvalCaller(types, retType, kind, emval_returnValue) {
  var argCount = types.length;
  var offsets = [];
  var offset = 0;
  for (var i = 0; i < argCount; ++i) {
    offsets.push(offset);
    offset += types[i]['argPackAdvance'];
  }
  return function (obj, func, destructorsRef, args) {
    var values = [];
    for (var j = 0; j < argCount; ++j) values.push(types[j].readValueFromPointer(args + offsets[j]));
    var rv = kind === 0 ? func.call.apply(func, [obj].concat(values)) : Reflect.construct(func, values);
    if (!retType.isVoid) return emval_returnValue(retType, destructorsRef, rv);
    return undefined;
  };
}
`;

/**
 * Remplace les deux générateurs `new Function` d’embind par des closures
 * équivalentes. La CSP stricte refuse `'unsafe-eval'`, même dans un Worker blob.
 */
export function patchBasisTranscoder(source: string): string {
  if (!source.includes(CRAFT_INVOKER_DYNAMIC) || !source.includes(EMVAL_DYNAMIC)) {
    throw new Error('Décodeur KTX2 local incompatible avec la CSP stricte.');
  }
  const patched = source
    .replace(CRAFT_INVOKER_DYNAMIC, CRAFT_INVOKER_STATIC)
    .replace(EMVAL_DYNAMIC, EMVAL_STATIC);
  if (patched.includes('newFunc(Function') || patched.includes('new Function')) {
    throw new Error('Décodeur KTX2 local incompatible avec la CSP stricte.');
  }
  return `${patched}\n${STATIC_INVOKER_HELPERS}`;
}

export interface Ktx2Assets {
  js: string;
  wasm: ArrayBuffer;
}

export function getKtx2Assets(): Ktx2Assets {
  return { js: patchBasisTranscoder(basisWrapper), wasm: dataUrlToArrayBuffer(basisWasmUrl, KTX2_MAX_BYTES) };
}
