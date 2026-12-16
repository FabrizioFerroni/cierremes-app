import angularConfig from '../../../../angular.json';

interface FileReplacement {
  replace: string;
  with: string;
}

describe('Configuración de build de producción (angular.json)', () => {
  it('no debe exigir environment.prod.ts en fileReplacements de production', () => {
    const prodConfig =
      angularConfig.projects.MisGastosApp.architect.build.configurations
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
