import angularConfig from '../../../../angular.json';
import packageJson from '../../../../package.json';

interface FileReplacement {
  replace: string;
  with: string;
}

describe('Configuración de build y proyecto (angular.json / package.json)', () => {
  it('debe usar el nombre de proyecto cierremes-app en package.json y angular.json', () => {
    expect(packageJson.name).toBe('cierremes-app');
    expect(angularConfig.projects['cierremes-app']).toBeDefined();
  });

  it('no debe exigir environment.prod.ts en fileReplacements de production', () => {
    const prodConfig =
      angularConfig.projects['cierremes-app'].architect.build.configurations
        .production as { fileReplacements?: FileReplacement[] };

    const replacements = prodConfig.fileReplacements ?? [];
    const usesEnvProd = replacements.some(
      (item) =>
        item.with.includes('environment.prod.ts') ||
        item.replace.includes('environment.prod.ts')
    );

    expect(usesEnvProd).toBeFalse();
  });
});
