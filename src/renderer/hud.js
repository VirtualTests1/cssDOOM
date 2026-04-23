/**
 * HUD updates via event subscription from stateManager.
 *
 * All HUD values (health, armor, ammo, face row, per-type ammo counts and
 * maximums) are set as custom properties on the #status container. CSS then
 * inherits these down to the digit elements, which use calc() to derive
 * individual digit sprite offsets.
 *
 * This module subscribes to state changes via stateManager.subscribe() and
 * only updates the DOM when relevant values actually change, eliminating
 * per-frame polling.
 */

import { state, stateManager } from '../game/state.js';
import { dom } from './dom.js';
import { WEAPONS } from '../game/constants.js';

const AMMO_TYPES = ['bullets', 'shells', 'rockets', 'cells'];

let _subscriptions = [];
let _initialized = false;

const WEAPON_CLASSES = { 2: 'has-weapon-2', 3: 'has-weapon-3', 4: 'has-weapon-4', 5: 'has-weapon-5', 6: 'has-weapon-6', 7: 'has-weapon-7' };

function _updateCurrentAmmo() {
    const weapon = WEAPONS[state.currentWeapon];
    const currentAmmo = weapon.ammoType ? Math.round(state.ammo[weapon.ammoType]) : 0;
    dom.status.style.setProperty('--ammo', currentAmmo);
}

function _updateHealth() {
    const currentHealth = Math.round(state.health);
    dom.status.style.setProperty('--health', currentHealth);

    const faceRow = currentHealth >= 80 ? 0 : currentHealth >= 60 ? 1 : currentHealth >= 40 ? 2 : currentHealth >= 20 ? 3 : 4;
    dom.status.style.setProperty('--face-row', faceRow);
}

function _updateArmor() {
    const currentArmor = Math.round(state.armor);
    dom.status.style.setProperty('--armor', currentArmor);
}

function _updateAmmoType(type) {
    const cur = Math.round(state.ammo[type]);
    dom.status.style.setProperty(`--ammo-${type}`, cur);

    const max = state.maxAmmo[type];
    dom.status.style.setProperty(`--max-${type}`, max);
}

function _updateWeaponOwnership() {
    for (let weaponSlot = 2; weaponSlot <= 7; weaponSlot++) {
        dom.renderer.classList.toggle(WEAPON_CLASSES[weaponSlot], state.ownedWeapons.has(weaponSlot));
    }
}

function _setupSubscriptions() {
    _subscriptions.push(
        stateManager.subscribe('health', _updateHealth),
        stateManager.subscribe('armor', _updateArmor),
        stateManager.subscribe('currentWeapon', () => {
            _updateCurrentAmmo();
        }),
        stateManager.subscribe('ownedWeapons', _updateWeaponOwnership)
    );

    for (const type of AMMO_TYPES) {
        _subscriptions.push(
            stateManager.subscribe(`ammo.${type}`, () => {
                _updateAmmoType(type);
                _updateCurrentAmmo();
            }),
            stateManager.subscribe(`maxAmmo.${type}`, () => {
                _updateAmmoType(type);
            })
        );
    }
}

function _clearSubscriptions() {
    for (const unsub of _subscriptions) {
        unsub();
    }
    _subscriptions = [];
}

export function initHud() {
    if (_initialized) return;

    _updateHealth();
    _updateArmor();
    _updateCurrentAmmo();
    _updateWeaponOwnership();
    for (const type of AMMO_TYPES) {
        _updateAmmoType(type);
    }

    _setupSubscriptions();
    _initialized = true;
}

export function updateHud() {
    if (!_initialized) {
        initHud();
    }
}

export function clearWeaponSlots() {
    dom.renderer.classList.remove(
        'has-weapon-2', 'has-weapon-3', 'has-weapon-4',
        'has-weapon-5', 'has-weapon-6', 'has-weapon-7'
    );
}

export function shutdownHud() {
    _clearSubscriptions();
    _initialized = false;
}
