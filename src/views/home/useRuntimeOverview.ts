import { computed } from 'vue';
import { remoteLibraries } from '@/utils/umd/state';
import { summarizeRuntime } from './runtime-summary';

export function useRuntimeOverview() {
  const summary = computed(() => summarizeRuntime(remoteLibraries.value));
  const failures = computed(() => remoteLibraries.value.filter(lib => lib.status === 'error'));
  const components = computed(() =>
    summary.value.successful.flatMap(lib =>
      (Array.isArray(lib.componentsDetailed) ? lib.componentsDetailed : [])
        .filter(component => component?.name || component?.tag)
        .map(component => ({
          id: [lib.name, component.name ?? component.tag].join('/'),
          title: component.zhName || component.displayName || component.title,
          name: component.name || component.tag,
        }))
    )
  );
  return { remoteLibraries, summary, failures, components };
}
