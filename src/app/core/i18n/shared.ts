/**
 * UI strings of the shared pickers / chart / numpad (shared/*.ts).
 * The main dictionary spreads this in: `...DICT_SHARED`.
 */
export const DICT_SHARED: Record<string, { en: string; uk: string }> = {
  // ---- pickers ----
  'pick.select': { en: 'Select', uk: 'Обрати' },
  'pick.close': { en: 'Close', uk: 'Закрити' },
  'pick.today': { en: 'Today', uk: 'Сьогодні' },
  'pick.yesterday': { en: 'Yesterday', uk: 'Вчора' },
  'pick.tomorrow': { en: 'Tomorrow', uk: 'Завтра' },
  'pick.daysAgo7': { en: '7 days ago', uk: '7 днів тому' },
  'pick.noteLegend': { en: 'Day with a note', uk: 'День із нотаткою' },
  'pick.goTo': { en: 'Go to', uk: 'Перейти до' },
  'pick.dateTime': { en: 'Date and time', uk: 'Дата і година' },
  'pick.time': { en: 'Time', uk: 'Час' },
  'pick.dayAria': { en: 'Day', uk: 'День' },
  'pick.hourAria': { en: 'Hour', uk: 'Година' },
  'pick.minuteAria': { en: 'Minutes', uk: 'Хвилини' },
  'pick.selectDates': { en: 'Select dates', uk: 'Обрати дати' },
  'pick.prevMonth': { en: 'Previous month', uk: 'Попередній місяць' },
  'pick.nextMonth': { en: 'Next month', uk: 'Наступний місяць' },
  // plural forms of the confirm button ({n} = count); uk: 1 дату, 2–4 дати, 5+ дат
  'pick.btnDates.zero': { en: 'Select dates', uk: 'Оберіть дати' },
  'pick.btnDates.one': { en: 'Select {n} date', uk: 'Обрати {n} дату' },
  'pick.btnDates.few': { en: 'Select {n} dates', uk: 'Обрати {n} дати' },
  'pick.btnDates.many': { en: 'Select {n} dates', uk: 'Обрати {n} дат' },
  'pick.btnDates.other': { en: 'Select {n} dates', uk: 'Обрати {n} дати' },
  // timeframe pills
  'pick.tfAria': { en: 'Time range', uk: 'Період' },
  'pick.tf.7': { en: '1W', uk: '1Т' },
  'pick.tf.30': { en: '1M', uk: '1М' },
  'pick.tf.90': { en: '3M', uk: '3М' },
  'pick.tf.180': { en: '6M', uk: '6М' },
  'pick.tf.365': { en: '1Y', uk: '1Р' },
  'pick.tf.all': { en: 'All', uk: 'Усе' },

  // ---- chart ----
  'chart.empty': { en: 'Not enough data yet', uk: 'Поки що замало даних' },
  'chart.aria': { en: 'Line chart', uk: 'Лінійний графік' },

  // ---- numpad ----
  'pad.hide': { en: 'Hide', uk: 'Сховати' },
  'pad.del': { en: 'Delete', uk: 'Стерти' },
  'pad.reset': { en: 'Clear', uk: 'Очистити' },
  'pad.swap': { en: 'Switch unit', uk: 'Змінити одиницю' },
  'pad.mode': { en: 'Switch between amount and target nutrient', uk: 'Перемкнути: кількість або цільовий нутрієнт' },
  'pad.cycle': { en: 'Next option', uk: 'Наступний варіант' },
  'pad.amount': { en: 'Amount', uk: 'Кількість' },
  'pad.kcal': { en: 'kcal', uk: 'ккал' },
  'pad.protein': { en: 'P', uk: 'Б' },
  'pad.fat': { en: 'F', uk: 'Ж' },
  'pad.carbs': { en: 'C', uk: 'В' },
  // what a chart shows and how it works (always under the chart)
  'hint.trend': {
    en: 'The line is the trend: your smoothed weight, without the day-to-day jumps from water, salt and food, so it shows where you are really heading. The faint dots behind it are your weigh-ins.',
    uk: 'Лінія — тренд: згладжена вага без щоденних стрибків через воду, сіль і їжу, тож вона показує, куди ти рухаєшся насправді. Бліді крапки позаду — твої зважування.',
  },
  'hint.scale': {
    en: 'Each dot is one weigh-in, exactly as the scale showed it. These jump from day to day with water, salt and food.',
    uk: 'Кожна крапка — одне зважування, як його показали ваги. Вони стрибають день у день через воду, сіль і їжу.',
  },
  'hint.expenditure': {
    en: 'The line is how many calories you burn a day. The app works it out from what you eat and how your weight trend changes, so the estimate gets sharper with every logged day and weigh-in. Dots show what you ate.',
    uk: 'Лінія — скільки калорій ти витрачаєш за день. Застосунок оцінює це з того, скільки ти з\'їв і як змінюється тренд ваги, тож оцінка точнішає з кожним записаним днем і зважуванням. Крапки — скільки ти з\'їв.',
  },
  'hint.balance': {
    en: 'Bars are what you ate each day, the line is your expenditure (or target). The balance is the difference: minus means you ate less than you burned. Today counts only once it is over.',
    uk: 'Стовпці — скільки ти з\'їв за день, лінія — витрата (або ціль). Баланс — їхня різниця: мінус означає, що з\'їдено менше, ніж витрачено. Сьогоднішній день рахується, коли закінчиться.',
  },
  'hint.intake': {
    en: 'Bars are the calories of each day, split into protein, fat and carbs; the dashed line is your calorie target. Over long periods a bar is the average of a week or a month.',
    uk: 'Стовпці — калорії за день, поділені на білки, жири й вуглеводи; пунктир — твоя ціль калорій. На довгих періодах стовпець — середнє за тиждень або місяць.',
  },
  'hint.nutrient': {
    en: 'Each bar is one day. Over long periods a bar is the average of a week or a month, and today is drawn lighter until it is over.',
    uk: 'Кожен стовпець — один день. На довгих періодах стовпець — середнє за тиждень або місяць, а сьогоднішній день світліший, поки не закінчився.',
  },
  'hint.measure': {
    en: 'Each point is one of your measurements; the line joins them over the chosen period.',
    uk: 'Кожна точка — твій замір, лінія з\'єднує їх за обраний період.',
  },
  'hint.bfVisual': {
    en: 'Values you picked by picture in the measurements: a rough estimate by eye, kept apart from your main body fat.',
    uk: 'Значення, які ти обрав за картинкою в замірах: приблизна оцінка на око, окремо від основного % жиру.',
  },
};
