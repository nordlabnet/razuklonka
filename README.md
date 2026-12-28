<a href="https://nordlab.net/ru/"><img src="docs/logo.svg" alt="NordLab" width="72"></a>

# Раскладка уклонов кровли

Бесплатный калькулятор клиновидной изоляции для плоских кровель. Подарок всем на Новый год и Рождество от [NordLab](https://nordlab.net/ru/).

**[Открыть калькулятор](https://razuklonka.pages.dev/)** · [Скачать архив](https://github.com/nordlabnet/razuklonka/archive/refs/heads/main.zip) · [Сайт NordLab](https://nordlab.net/ru/)

![План клиновидных плит в калькуляторе](docs/screenshot.png)

Нарисуйте кровлю любой формы, и страница подберёт воронки, разложит клинья, проверит сток воды, посчитает плиты и сравнит стоимость у разных производителей.

**Как запустить:** откройте [razuklonka.pages.dev](https://razuklonka.pages.dev/) или скачайте архив, распакуйте и откройте `index.html` в браузере. Устанавливать ничего не нужно, скачанная страница работает и без интернета. Кровля и цены остаются на вашем компьютере.

## Что умеет

- Контур кровли линиями, дугами и прямоугольниками с точными размерами, либо из DXF.
- Шахты, зоны, где воронки ставить нельзя, свои воронки, выпуски через фасад.
- Подбор числа и мест воронок. Дождь по СП 30.13330.2020 и СП 32.13330.2018, 153 города России.
- Две схемы: конверты к воронкам и ендовы с ромбами.
- Проверка: поверхность собирается заново по плитам, и по ней пускается вода.
- План плит, схема уклонов, слои плоских плит, карты раскроя, порядок работ на кровле.
- Выгрузка в PDF, DXF и XLSX.
- Сравнение: одна кровля, одни и те же воронки, все серии, итог в рублях.

## Цены

1. Нажмите «Шаблон цен» и откройте файл в Excel.
2. Впишите цены: за штуку, упаковку, м³ или м². Все одинаково, с НДС или без него.
3. Загрузите файл обратно и нажмите «Сравнить все серии».

Цен в программе нет, их вписываете вы.

## Производители

| Серия | Материал | Уклон, % | Контруклон, % |
|---|---|---|---|
| [ТЕХНОНИКОЛЬ CARBON PROF SLOPE](https://www.tn.ru/catalogue/ekstruzionnyy-penopolistirol/tehnonikol_carbon_prof_slope/) | XPS | 2,1 | 4,2 |
| [ТЕХНОНИКОЛЬ LOGICPIR SLOPE СХ/СХ](https://www.tn.ru/catalogue/teploizolyatsionnye-plity-pir/plity-teploizolyatsionnye-logicpir-skh-skh-slope/) | PIR | 1,7 | 3,4 |
| [ТЕХНОНИКОЛЬ LOGICPIR SLOPE СХМ/СХМ](https://www.tn.ru/catalogue/teploizolyatsionnye-plity-pir/plity-teploizolyatsionnye-logicpir-skhm-skhm-slope/) | PIR | 1,7 | 3,4 |
| [ТЕХНОНИКОЛЬ ТЕХНОРУФ Н ПРОФ КЛИН](https://www.tn.ru/catalogue/kamennaya-vata-tekhnonikol/tehnoruf_klin_1_7/) | Каменная вата | 2,1 | 4,2 |
| [ТЕХНОНИКОЛЬ ТЕХНОРУФ В ЭКСТРА КЛИН](https://www.tn.ru/catalogue/kamennaya-vata-tekhnonikol/tekhnoruf-v-ekstra-klin-1-7/) | Каменная вата | 2,1 | 4,2 |
| [ПЕНОПЛЭКС УКЛОН](https://www.penoplex.ru/katalog/penopleks-uklon/) | XPS | 1,7 | 3,4 |
| [PirroGroup PirroSlope](https://pirrogroup.ru/resheniya/klinovidnye-pir-plity-pirroslope.html) | PIR | 1,7 | 3,4 |
| [ХотРок Руф Н Клин 2,1 %](https://razuklonka.ru/) | Каменная вата | 2,1 | 4,2 |
| [ХотРок Руф Н Клин 1,7 %](https://razuklonka.ru/) | Каменная вата | 1,7 | нет |
| [ХотРок Руф Н ПРО Клин 2,1 %](https://razuklonka.ru/) | Каменная вата | 2,1 | 4,2 |
| [ХотРок Руф Н ПРО Клин 1,7 %](https://razuklonka.ru/) | Каменная вата | 1,7 | нет |
| [ISOROC КЛИН](https://www.isoroc.ru/produkciya/stroitelnaya-izolyaciya/klinovidnaya-teploizolyaciya-isoroc-klin) | Каменная вата | 2,5 | 4,2 |

Размеры взяты из каталогов по ссылкам и сверены 28.12.2026. NordLab не связан с этими производителями. Названия серий принадлежат их владельцам. Перед заказом проверьте размеры и наличие у поставщика.

## Чего программа не делает

- Не заменяет проект. Результат предварительный, перед работами его должен проверить инженер.
- Сравнивает только уклонообразующий слой. XPS, PIR и каменная вата отличаются по теплопроводности, прочности и горючести, замену согласуйте с проектировщиком.
- Не смешивает плиты разных производителей в одной раскладке.
- Не считает стояки, аварийный водосток, крепёж и запас на бой.

Зазор между клиньями 5 мм, предел толщины 210 мм, отступ воронки от края 0,6 м и наименьший уклон ендовы 0,6 % стоят по умолчанию. Это рабочие допущения, их можно изменить в настройках.

## Ошибки и предложения

Нашли ошибку в размерах или хотите добавить серию, напишите в [Issues](https://github.com/nordlabnet/razuklonka/issues) и приложите ссылку на каталог производителя. Не выкладывайте туда чужие прайсы и личные данные.

## Для разработчиков

Нужны Node.js и Python 3.

```
npm install --ignore-scripts
npm run build      # собирает index.html из src
npm test           # расчёт, несколько минут
npm run test:page  # страница, нужен Playwright
```

| Файл | Что в нём |
|---|---|
| `src/series.js` | размеры плит всех серий |
| `src/core.js` | форма уклонов, раскладка, раскрой |
| `src/verify.js` | независимая проверка раскладки |
| `src/prices.js` | шаблон цен, чтение Excel и CSV, стоимость |
| `src/draw.js` | чертежи, PDF, DXF, XLSX |
| `src/cities.js` | города и дождь |
| `src/pen.js` | построение контура |
| `src/page.html` | страница |

Чтобы добавить серию, опишите её плиты в `src/series.js`, дайте ссылку на каталог и запустите `node test/series.js`.

## Лицензия

[MIT](LICENSE): пользуйтесь, меняйте, встраивайте, сохраняя имя NordLab в тексте лицензии. Программа даётся без гарантий.

Внутри [jsPDF](licenses/jsPDF-MIT.txt) (MIT), [clipper-lib](licenses/clipper-lib-BSL-1.0.txt) (Boost) и [шрифт на основе Liberation Sans](licenses/Font-OFL-1.1.txt) (SIL OFL).

## In English

A free calculator for tapered roof insulation, a New Year and Christmas gift from [NordLab](https://nordlab.net/en/). Draw any flat roof, get drains, board layout, cutting maps, drawings (PDF, DXF, XLSX) and a cost comparison between manufacturers. The interface is in Russian; board sizes and rainfall data are for the Russian market. MIT license.
