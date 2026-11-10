const absolute = /^\/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

export function planDockerInputBind(realWorkspace: string, realSource: string) {
  if (!absolute.test(realWorkspace) || !absolute.test(realSource) || !realSource.startsWith(realWorkspace + '/')) {
    throw new Error('Input path outside workspace');
  }
  return ['--mount', 'type=bind,source=' + realSource + ',target=/job/input,readonly,bind-recursive=readonly'];
}
