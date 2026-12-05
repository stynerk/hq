const protectedGlobs = ['**/.env', '**/*.pem', '**/*.key', '**/bots/*/private'];
const withDescendants = globs => globs.flatMap(glob => [glob, `${glob}/**`]);

export function claudeProtectedWorkGlobs() {
  // Claude's shell sandbox does not support Codex's negated character classes.
  return withDescendants([...protectedGlobs, '**/.env.*']);
}

export function codexProtectedWorkGlobs() {
  const example = 'example';
  // Codex deny rules override allow rules. Match every suffix except exactly “example”.
  const otherSuffixes = Array.from(example, (character, index) => {
    const prefix = example.slice(0, index);
    return [prefix, `${prefix}[!${character}]*`];
  }).flat();
  return withDescendants([
    ...protectedGlobs,
    ...otherSuffixes.map(suffix => `**/.env.${suffix}`),
    `**/.env.${example}?*`,
  ]);
}

export function isProtectedWorkPath(file) {
  const parts = file.toLowerCase().split('/');
  return parts.some((part, index) =>
    part === '.env' || (part.startsWith('.env.') && part !== '.env.example') ||
    part.endsWith('.pem') || part.endsWith('.key') ||
    (part === 'private' && parts[index - 2] === 'bots'));
}
