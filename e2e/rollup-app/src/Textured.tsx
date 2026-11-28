import { ds } from './ds';

export const Textured = ds
  .styles({ backgroundImage: '{images.texture}' })
  .asElement('div');

export const TexturedPreview = () => <Textured />;
