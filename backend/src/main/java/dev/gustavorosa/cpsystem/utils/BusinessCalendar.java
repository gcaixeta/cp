package dev.gustavorosa.cpsystem.utils;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.MonthDay;
import java.util.Set;

/**
 * Dias úteis para vencimento de parcelas: fins de semana, feriados nacionais e feriados
 * municipais de Patrocínio (MG). Pontos facultativos, como o Carnaval, contam como dia útil.
 */
public final class BusinessCalendar {

    private static final Set<MonthDay> FIXED_HOLIDAYS = Set.of(
            // Nacionais
            MonthDay.of(1, 1),   // Confraternização Universal
            MonthDay.of(4, 21),  // Tiradentes
            MonthDay.of(5, 1),   // Dia do Trabalho
            MonthDay.of(9, 7),   // Independência
            MonthDay.of(10, 12), // Nossa Senhora Aparecida
            MonthDay.of(11, 2),  // Finados
            MonthDay.of(11, 15), // Proclamação da República
            MonthDay.of(12, 25), // Natal
            // Patrocínio (MG)
            MonthDay.of(4, 7),
            MonthDay.of(8, 15),
            MonthDay.of(9, 8));

    private static final MonthDay BLACK_AWARENESS_DAY = MonthDay.of(11, 20);
    /** Lei 14.759/2023: feriado nacional a partir de 2024. */
    private static final int BLACK_AWARENESS_DAY_SINCE = 2024;

    private BusinessCalendar() {
    }

    public static boolean isBusinessDay(LocalDate date) {
        return date.getDayOfWeek() != DayOfWeek.SATURDAY
                && date.getDayOfWeek() != DayOfWeek.SUNDAY
                && !isHoliday(date);
    }

    /** A própria data, se for dia útil; senão, o próximo dia útil. */
    public static LocalDate nextBusinessDayOrSame(LocalDate date) {
        LocalDate day = date;
        while (!isBusinessDay(day)) {
            day = day.plusDays(1);
        }
        return day;
    }

    static boolean isHoliday(LocalDate date) {
        MonthDay monthDay = MonthDay.from(date);
        if (FIXED_HOLIDAYS.contains(monthDay)) {
            return true;
        }
        if (monthDay.equals(BLACK_AWARENESS_DAY)) {
            return date.getYear() >= BLACK_AWARENESS_DAY_SINCE;
        }
        LocalDate easter = easterSunday(date.getYear());
        return date.equals(easter.minusDays(2))   // Sexta-feira Santa
                || date.equals(easter.plusDays(60)); // Corpus Christi (municipal)
    }

    /** Algoritmo gregoriano de Meeus/Jones/Butcher. */
    static LocalDate easterSunday(int year) {
        int a = year % 19;
        int b = year / 100;
        int c = year % 100;
        int d = b / 4;
        int e = b % 4;
        int f = (b + 8) / 25;
        int g = (b - f + 1) / 3;
        int h = (19 * a + b - d - g + 15) % 30;
        int i = c / 4;
        int k = c % 4;
        int l = (32 + 2 * e + 2 * i - h - k) % 7;
        int m = (a + 11 * h + 22 * l) / 451;
        int n = h + l - 7 * m + 114;
        return LocalDate.of(year, n / 31, n % 31 + 1);
    }
}
