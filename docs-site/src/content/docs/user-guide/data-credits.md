---
title: Data and open source
description: The open data behind the ShootSpot viewfinder and weather, with credits and licences.
sidebar:
  order: 9
---

The viewfinder's camera list combines three open projects. We merged them, removed duplicates and left out sizes that could not be right. Thank you to everyone who maintains them.

| Project                                                                           | By                                         | Licence                                                                          |
| --------------------------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------- |
| [OpenSpecs.Video](https://www.openspecs.video)                                    | Samuel Gursky                              | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                        |
| [Camera Sensor Database](https://github.com/EmberLightVFX/Camera-Sensor-Database) | Ember Light, Jacob Danell and contributors | [MIT](https://github.com/EmberLightVFX/Camera-Sensor-Database/blob/main/LICENSE) |
| [CameraSensorDatabase](https://github.com/perholmes/CameraSensorDatabase)         | Per Holmes, Hollywood Camera Work          | [MIT](https://github.com/perholmes/CameraSensorDatabase/blob/main/LICENSE)       |

Camera data adapted from OpenSpecs.Video, CC BY 4.0. Camera Sensor Database is Copyright (c) 2024 Ember Light, Jacob Danell. CameraSensorDatabase is Copyright (c) 2026 Per Holmes.

You can [download the combined camera list](/shootspot/data/cameras.json) as JSON under CC BY 4.0. Each camera names the project it came from (`s`).

The lens list is our own, written from published specifications.

Camera and lens names are trademarks of their owners. They are used only to identify the equipment and imply no endorsement.

## Weather and terrain

[Weather data by Open-Meteo.com](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The height of the surrounding land also comes from Open-Meteo. We round the values and work out the light and the time the sun clears the hills from them.

## MIT licence

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
