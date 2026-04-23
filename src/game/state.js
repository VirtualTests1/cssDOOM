/**
 * Mutable game state accessible by all modules.
 *
 * This is the shared data bridge between game logic and renderer.
 * Game logic writes gameplay fields (positions, health, AI).
 * Renderer reads them and updates visuals accordingly.
 *
 * Event Subscription System:
 * - Subscribe to specific state field changes using stateManager.subscribe()
 * - Use stateManager.set() to update fields and trigger events
 * - Direct property access is still supported for backward compatibility
 *   but will NOT trigger change events
 */

// ── Internal State Storage ────────────────────────────────────────────────

const _state = {
    skillLevel: 1,

    playerX: 0,
    playerY: 0,
    playerZ: 0,
    playerAngle: 0,
    floorHeight: 0,

    health: 100,
    armor: 0,
    armorType: 0,
    ammo: { bullets: 50, shells: 0, rockets: 0, cells: 0 },
    maxAmmo: { bullets: 200, shells: 50, rockets: 50, cells: 300 },
    hasBackpack: false,
    isDead: false,
    deathTime: 0,
    currentWeapon: 2,
    ownedWeapons: new Set([1, 2]),
    isFiring: false,
    sectorDamageTimer: 0,
    collectedKeys: new Set(),
    powerups: {},

    doorState: new Map(),
    liftState: new Map(),
    crusherState: new Map(),

    things: [],
    projectiles: [],
    nextProjectileId: 0,
};

// ── Debug flags ──────────────────────────────────────────────────────────

export const debug = {
    noEnemyAttack: false,
    noEnemyMove: false,
    noclip: false,
};

// ── Event Subscription System ─────────────────────────────────────────────

const _subscribers = new Map();
let _batchDepth = 0;
const _pendingNotifications = [];

let _nextSubscriberId = 1;

function _notifySubscribers(field, oldValue, newValue) {
    const subs = _subscribers.get(field);
    if (!subs) return;

    for (const [id, callback] of subs) {
        try {
            callback(newValue, oldValue, field);
        } catch (e) {
            console.error(`Error in state subscriber for "${field}":`, e);
        }
    }
}

function _queueNotification(field, oldValue, newValue) {
    if (_batchDepth > 0) {
        _pendingNotifications.push({ field, oldValue, newValue });
    } else {
        _notifySubscribers(field, oldValue, newValue);
    }
}

function _flushPendingNotifications() {
    for (const { field, oldValue, newValue } of _pendingNotifications) {
        _notifySubscribers(field, oldValue, newValue);
    }
    _pendingNotifications.length = 0;
}

// ── Public State Manager API ─────────────────────────────────────────────

export const stateManager = {
    get(field) {
        if (field === undefined) return _state;
        return _state[field];
    },

    getAmmo(type) {
        return _state.ammo[type];
    },

    getMaxAmmo(type) {
        return _state.maxAmmo[type];
    },

    set(field, value) {
        const oldValue = _state[field];

        if (oldValue === value) return false;

        _state[field] = value;

        _queueNotification(field, oldValue, value);

        if (field === 'health' || field === 'armor') {
            _queueNotification('playerStats', null, null);
        }

        return true;
    },

    setAmmo(type, value) {
        const oldValue = _state.ammo[type];
        if (oldValue === value) return false;

        _state.ammo[type] = value;
        _queueNotification(`ammo.${type}`, oldValue, value);
        _queueNotification('ammo', null, null);
        return true;
    },

    setMaxAmmo(type, value) {
        const oldValue = _state.maxAmmo[type];
        if (oldValue === value) return false;

        _state.maxAmmo[type] = value;
        _queueNotification(`maxAmmo.${type}`, oldValue, value);
        return true;
    },

    modifyAmmo(type, delta) {
        return this.setAmmo(type, _state.ammo[type] + delta);
    },

    setHealth(value) {
        return this.set('health', Math.max(0, value));
    },

    setArmor(value, type) {
        const changed = this.set('armor', value);
        if (type !== undefined && type !== _state.armorType) {
            _state.armorType = type;
            _queueNotification('armorType', _state.armorType, type);
        }
        return changed;
    },

    setPlayerPosition(x, y, z, angle) {
        let changed = false;

        if (x !== undefined && x !== _state.playerX) {
            _queueNotification('playerX', _state.playerX, x);
            _state.playerX = x;
            changed = true;
        }
        if (y !== undefined && y !== _state.playerY) {
            _queueNotification('playerY', _state.playerY, y);
            _state.playerY = y;
            changed = true;
        }
        if (z !== undefined && z !== _state.playerZ) {
            _queueNotification('playerZ', _state.playerZ, z);
            _state.playerZ = z;
            changed = true;
        }
        if (angle !== undefined && angle !== _state.playerAngle) {
            _queueNotification('playerAngle', _state.playerAngle, angle);
            _state.playerAngle = angle;
            changed = true;
        }

        if (changed) {
            _queueNotification('playerPosition', null, null);
        }
        return changed;
    },

    setCurrentWeapon(slot) {
        const oldValue = _state.currentWeapon;
        if (oldValue === slot) return false;

        _state.currentWeapon = slot;
        _queueNotification('currentWeapon', oldValue, slot);
        return true;
    },

    addOwnedWeapon(slot) {
        if (_state.ownedWeapons.has(slot)) return false;

        _state.ownedWeapons.add(slot);
        _queueNotification('ownedWeapons', null, null);
        return true;
    },

    removeOwnedWeapon(slot) {
        if (!_state.ownedWeapons.has(slot)) return false;

        _state.ownedWeapons.delete(slot);
        _queueNotification('ownedWeapons', null, null);
        return true;
    },

    addCollectedKey(color) {
        if (_state.collectedKeys.has(color)) return false;

        _state.collectedKeys.add(color);
        _queueNotification('collectedKeys', null, null);
        return true;
    },

    clearCollectedKeys() {
        if (_state.collectedKeys.size === 0) return false;

        _state.collectedKeys.clear();
        _queueNotification('collectedKeys', null, null);
        return true;
    },

    setPowerup(name, duration) {
        const oldValue = _state.powerups[name];
        _state.powerups[name] = duration;
        _queueNotification(`powerups.${name}`, oldValue, duration);
        _queueNotification('powerups', null, null);
        return true;
    },

    removePowerup(name) {
        if (!(name in _state.powerups)) return false;

        const oldValue = _state.powerups[name];
        delete _state.powerups[name];
        _queueNotification(`powerups.${name}`, oldValue, undefined);
        _queueNotification('powerups', null, null);
        return true;
    },

    batch(callback) {
        try {
            _batchDepth++;
            callback();
        } finally {
            _batchDepth--;
            if (_batchDepth === 0) {
                _flushPendingNotifications();
            }
        }
    },

    subscribe(field, callback) {
        if (!_subscribers.has(field)) {
            _subscribers.set(field, new Map());
        }

        const id = _nextSubscriberId++;
        _subscribers.get(field).set(id, callback);

        return () => {
            const subs = _subscribers.get(field);
            if (subs) {
                subs.delete(id);
                if (subs.size === 0) {
                    _subscribers.delete(field);
                }
            }
        };
    },

    subscribeMany(fields, callback) {
        const unsubscribers = fields.map(field => this.subscribe(field, callback));
        return () => unsubscribers.forEach(unsub => unsub());
    },

    once(field, callback) {
        const unsubscribe = this.subscribe(field, (newValue, oldValue, f) => {
            unsubscribe();
            callback(newValue, oldValue, f);
        });
        return unsubscribe;
    },
};

// ── Backward Compatible State Proxy ───────────────────────────────────────
//
// This proxy allows existing code to continue using direct property access
// like `state.health = 50` while still triggering change events for simple
// top-level properties.
//
// Note: Direct mutations of nested objects (state.ammo.bullets = 10) or
// collections (state.things.push(...)) will NOT trigger events. For those,
// use stateManager.setAmmo(), stateManager.set(), etc.

export const state = new Proxy(_state, {
    get(target, prop) {
        return target[prop];
    },

    set(target, prop, value) {
        const oldValue = target[prop];

        if (oldValue === value) return true;

        target[prop] = value;

        _queueNotification(prop, oldValue, value);

        if (prop === 'health' || prop === 'armor') {
            _queueNotification('playerStats', null, null);
        }

        return true;
    },
});
