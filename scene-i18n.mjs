// Jelenetsor-feliratok. 2026-12-01: egy szótár – itt csak a magyar forrásszöveg van; a fordítás a locales/*.json-ban,
// helyhez kötve („scene.<kulcs>::…”), ahol ugyanaz a magyar szó máshol mást jelent.
import {contextText} from './i18n-ui.mjs';
export const SCENE_HU={
 "continue":"Következő jelenetrész",
 "sequence":"Jelenetsor",
 "assemble":"Összeállítás a videóstúdióban ↗",
 "sequenceHelp":"Válassz változatot, nézd vissza, vagy készíts új részt. A korábbi részek megmaradnak.",
 "view":"Megnézés",
 "part":"Rész",
 "variant":"Változat",
 "regenerate":"Új változat ebből a részből",
 "close":"Bezárás",
 "preparing":"A forrás és a képkocka előkészítése…",
 "sourceMissing":"Az eredeti kezdőkép nem érhető el. Ellenőrizd a motort és a forrásfájlt.",
 "prepareHelp":"A kiválasztott videó modellje, LoRA-i és mintavételezése megmarad. A terv betöltése még nem indít generálást.",
 "startFrame":"Eredeti kezdőkép",
 "lastFrame":"Utolsó képkocka",
 "nextAction":"Mi történjen ebben a részben?",
 "camera":"Kameramozgás",
 "audio":"Hangutasítás · opcionális",
 "audioHelp":"Például: hullámzás, szél, távoli sirályok; zene nélkül.",
 "duration":"Hossz · másodperc",
 "seed":"Kezdő seed",
 "sourcePrompt":"A forrásvideó promptja",
 "loadPlan":"Terv betöltése az alkotófelületre",
 "loaded":"A jelenetrész terve betöltve. Ellenőrizd, majd indítsd a generálást.",
 "assemblyReady":"A jelenetsor a vágóasztalon van. Az exportot külön indíthatod."
};
// A nyelvet a Hub felülete adja (a régi hívások kedvéért a paraméter megmarad).
export const sceneText=(language,key)=>SCENE_HU[key]===undefined?key:contextText('scene.'+key,SCENE_HU[key]);
