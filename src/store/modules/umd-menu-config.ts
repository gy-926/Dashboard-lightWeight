import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

interface LibConfig {
  enabled: boolean;
  components: Record<string, boolean>;
}

type UmdMenuConfig = Record<string, LibConfig>;
const STORAGE_KEY = 'kivii-umd-menu-config';

// Names come from UMD manifests. Treat even "__proto__" as a literal key.
function dictionary<T>(): Record<string, T> {
  return Object.create(null);
}

function loadFromStorage(): UmdMenuConfig {
  const config = dictionary<LibConfig>();
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return config;
    for (const name of Object.keys(data)) {
      const item = data[name];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const components = dictionary<boolean>();
      for (const [key, value] of Object.entries(item.components || {})) {
        if (value === false) components[key] = false;
      }
      config[name] = { enabled: item.enabled !== false, components };
    }
  } catch {
    // A damaged or unavailable local cache must not prevent the sidebar loading.
  }
  return config;
}

export const useUmdMenuConfigStore = defineStore('umd-menu-config', () => {
  const config = ref<UmdMenuConfig>(loadFromStorage());
  const storageError = ref(false);

  watch(config, value => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      storageError.value = false;
    } catch {
      storageError.value = true;
    }
  }, { deep: true });

  function isLibVisible(libName: string): boolean {
    return config.value[libName]?.enabled !== false;
  }

  function isComponentVisible(libName: string, compName: string): boolean {
    return isLibVisible(libName) && config.value[libName]?.components?.[compName] !== false;
  }

  function update(libName: string, enabled: boolean, components: LibConfig['components']) {
    if (enabled && !Object.keys(components).length) delete config.value[libName];
    else config.value[libName] = { enabled, components };
  }

  function toggleLib(libName: string) {
    update(libName, !isLibVisible(libName), config.value[libName]?.components ?? dictionary<boolean>());
  }

  function setComponents(libName: string, names: string[], visible: boolean, allNames = names) {
    if (!names.length || (!visible && !isLibVisible(libName))) return;
    const components = Object.assign(dictionary<boolean>(), config.value[libName]?.components);
    // Reopening part of a hidden library must not reveal siblings outside a search.
    if (!isLibVisible(libName)) {
      for (const name of allNames) components[name] = false;
    }
    for (const name of names) {
      if (visible) delete components[name];
      else components[name] = false;
    }
    update(libName, true, components);
  }

  function toggleComponent(libName: string, compName: string) {
    setComponents(libName, [compName], !isComponentVisible(libName, compName));
  }

  function resetLib(libName: string) {
    delete config.value[libName];
  }

  function resetAll() {
    config.value = dictionary<LibConfig>();
  }

  return {
    config, storageError, isLibVisible, isComponentVisible, toggleLib,
    toggleComponent, setComponents, resetLib, resetAll,
  };
});
