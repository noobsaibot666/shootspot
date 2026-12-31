/** Shown in the app (Settings → Data & open source) and on the website. Licences require it. */
export interface GearCredit {
  name: string;
  author: string;
  licence: string;
  url: string;
  licenceUrl: string;
  note: string;
}

export const GEAR_CREDITS: readonly GearCredit[] = [
  {
    name: 'OpenSpecs.Video',
    author: 'Samuel Gursky',
    licence: 'CC BY 4.0',
    url: 'https://www.openspecs.video',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    note: 'Camera data adapted from OpenSpecs.Video, CC BY 4.0.',
  },
  {
    name: 'Camera Sensor Database',
    author: 'Ember Light, Jacob Danell and contributors',
    licence: 'MIT',
    url: 'https://github.com/EmberLightVFX/Camera-Sensor-Database',
    licenceUrl: 'https://github.com/EmberLightVFX/Camera-Sensor-Database/blob/main/LICENSE',
    note: 'Additional cameras and recording formats. Copyright (c) 2024 Ember Light, Jacob Danell.',
  },
  {
    name: 'CameraSensorDatabase',
    author: 'Per Holmes, Hollywood Camera Work',
    licence: 'MIT',
    url: 'https://github.com/perholmes/CameraSensorDatabase',
    licenceUrl: 'https://github.com/perholmes/CameraSensorDatabase/blob/main/LICENSE',
    note: 'Film formats and older cameras. Copyright (c) 2026 Per Holmes.',
  },
];

export const TRADEMARK_NOTE =
  'Camera and lens names are trademarks of their owners. They are used only to identify the equipment and imply no endorsement.';

/** The MIT licence text both MIT datasets ask to be kept with copies of their data. */
export const MIT_TEXT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
