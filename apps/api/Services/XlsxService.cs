using System.Globalization;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using StudyPlans.Api.Models;

namespace StudyPlans.Api.Services;

public class ParsedRow
{
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string? ParentCode { get; set; }
    public string? TypeCode { get; set; }
    public string? SubtypeCode { get; set; }
    public int TotalHours { get; set; }
    public int[] Hours { get; set; } = new int[8];
    public List<(int Semester, string Raw, AttestationKind Kind)> Forms { get; set; } = new();
}

public class ParsedPlan
{
    public string Specialty { get; set; } = "";
    public string AcademicYear { get; set; } = "";
    public List<ParsedRow> Rows { get; set; } = new();
    public List<string> Warnings { get; set; } = new();
}

public class XlsxService
{
    private static readonly Dictionary<string, int> Roman = new()
    {
        ["I"] = 1, ["II"] = 2, ["III"] = 3, ["IV"] = 4,
        ["V"] = 5, ["VI"] = 6, ["VII"] = 7, ["VIII"] = 8
    };

    private static readonly Dictionary<string, AttestationKind> KindMap = new()
    {
        ["Э"] = AttestationKind.EXAM,
        ["ДЗ"] = AttestationKind.DIFF_CREDIT,
        ["КДЗ"] = AttestationKind.COMPLEX_DIFF_CREDIT,
        ["КЭ"] = AttestationKind.COMPLEX_EXAM,
        ["ЭМ"] = AttestationKind.MODULE_EXAM,
        ["З"] = AttestationKind.CREDIT,
        ["ЗМ"] = AttestationKind.CREDIT_GRADED,
        ["ЗАЩ"] = AttestationKind.DEFENSE,
        ["ЗАЩИТА"] = AttestationKind.DEFENSE
    };

    private static string Text(IXLCell cell)
    {
        if (cell.IsEmpty()) return "";
        var s = cell.GetString();
        return Regex.Replace(s.Replace('\n', ' '), @"\s+", " ").Trim();
    }

    private static int Num(IXLCell cell)
    {
        var t = Text(cell).Replace(" ", "");
        if (double.TryParse(t, NumberStyles.Any, CultureInfo.InvariantCulture, out var d))
            return (int)Math.Round(d);
        return 0;
    }

    private static string NormalizeCode(string raw)
    {
        var s = raw.Trim().ToUpperInvariant();
        s = Regex.Replace(s, @"([А-ЯЁA-Z])\s+(\d)", "$1.$2");
        s = Regex.Replace(s, @"(\d)\s+(\d)", "$1.$2");
        s = Regex.Replace(s, @"\s+", "");
        s = Regex.Replace(s, @"^(ПМ\.\d+)(ЭМ)$", "$1 $2");
        return s;
    }

    private static bool IsUpperName(string name)
    {
        var letters = Regex.Replace(name, @"[^А-ЯЁA-Zа-яёa-z]", "");
        return letters.Length > 0 && letters == letters.ToUpperInvariant();
    }

    // ------------------------------------------------------------------ разбор
    public ParsedPlan Parse(Stream stream)
    {
        var wb = new XLWorkbook(stream);

        IXLWorksheet? sheet = null;
        var idxCol = 0;
        var headerRow = 0;

        foreach (var ws in wb.Worksheets)
        {
            var lastRow = ws.LastRowUsed()?.RowNumber() ?? 0;
            var lastCol = ws.LastColumnUsed()?.ColumnNumber() ?? 0;
            for (var r = 1; r <= Math.Min(lastRow, 40) && sheet == null; r++)
            {
                for (var c = 1; c <= Math.Min(lastCol, 10); c++)
                {
                    if (Text(ws.Cell(r, c)).ToLowerInvariant() == "индекс")
                    {
                        sheet = ws;
                        idxCol = c;
                        headerRow = r;
                        break;
                    }
                }
            }
            if (sheet != null) break;
        }

        if (sheet == null)
            throw new InvalidOperationException("В файле не найден учебный план: не обнаружена колонка «Индекс».");

        var nameCol = idxCol + 1;
        var lastRowNo = sheet.LastRowUsed()?.RowNumber() ?? 0;
        var lastColNo = sheet.LastColumnUsed()?.ColumnNumber() ?? 0;

        var semesterCols = new List<(int Col, int Sem)>();
        var attestationCols = new List<(int Col, int Sem)>();
        var totalCol = 0;

        for (var r = headerRow; r <= Math.Min(headerRow + 6, lastRowNo); r++)
        {
            for (var c = 1; c <= lastColNo; c++)
            {
                var t = Text(sheet.Cell(r, c));
                if (t.Length == 0) continue;
                var low = t.ToLowerInvariant().Replace('ё', 'е');

                var m = Regex.Match(low, @"^семестр\s*(\d+)$");
                if (m.Success)
                {
                    semesterCols.Add((c, int.Parse(m.Groups[1].Value)));
                    continue;
                }
                if (low == "всего в семестр" && semesterCols.All(x => x.Col != c))
                {
                    semesterCols.Add((c, 0));
                    continue;
                }
                m = Regex.Match(low, @"^аттестация\s*(\d+)$");
                if (m.Success)
                {
                    attestationCols.Add((c, int.Parse(m.Groups[1].Value)));
                    continue;
                }
                m = Regex.Match(t, @"^([IVX]+)\s+семестр$", RegexOptions.IgnoreCase);
                if (m.Success && Roman.TryGetValue(m.Groups[1].Value.ToUpperInvariant(), out var sem))
                {
                    attestationCols.Add((c, sem));
                    continue;
                }
                if (totalCol == 0 && (low.Contains("объем образовательной нагрузки") || low == "всего часов"))
                {
                    totalCol = c;
                }
            }
        }

        var hoursCols = semesterCols.Where(x => x.Sem > 0).OrderBy(x => x.Sem).ToList();
        if (hoursCols.Count == 0)
        {
            hoursCols = semesterCols.OrderBy(x => x.Col)
                .Select((x, i) => (Col: x.Col, Sem: i + 1)).ToList();
        }
        if (hoursCols.Count == 0)
            throw new InvalidOperationException("В файле не найдены колонки семестров (часы)");
        if (totalCol == 0) totalCol = hoursCols[0].Col - 1;

        var rows = new List<ParsedRow>();
        var warnings = new List<string>();
        string? lastRoot = null;
        string? last00 = null;
        var autoCode = 1;

        for (var r = headerRow + 1; r <= lastRowNo; r++)
        {
            var rawCode = Text(sheet.Cell(r, idxCol)).Trim();
            var rawName = Text(sheet.Cell(r, nameCol)).Trim();

            if (rawCode.ToUpperInvariant() == "ИТОГО") break;
            if (rawCode.Length == 0 && rawName.Length == 0) continue;
            if (rawName.Length == 0) continue;
            if (Regex.IsMatch(rawCode, @"^индекс$", RegexOptions.IgnoreCase)) continue;
            if (Regex.IsMatch(rawName, @"^наименование циклов", RegexOptions.IgnoreCase)) continue;
            if (Regex.IsMatch(rawCode, @"^(промежуточная|итого|всего)", RegexOptions.IgnoreCase)) break;

            var code = NormalizeCode(rawCode);
            if (code.Length == 0)
            {
                code = $"Б/К-{autoCode++}";
                warnings.Add($"Строка {r}: не указан индекс, присвоен {code}");
            }

            var isSection = Regex.IsMatch(code, @"^[А-ЯЁ]+\.00$");
            string? parentCode = null;
            var typeCode = lastRoot;
            string? subtypeCode = null;

            if (isSection)
            {
                if (IsUpperName(rawName))
                {
                    lastRoot = code;
                    typeCode = code;
                    parentCode = null;
                }
                else
                {
                    parentCode = lastRoot;
                    subtypeCode = code;
                    typeCode = lastRoot;
                }
                last00 = code;
            }
            else
            {
                var pm = Regex.Match(code, @"^ПМ\.(\d+)(\s*ЭМ)?$");
                var mdk = Regex.Match(code, @"^МДК\.(\d+)\.(\d+)$");
                var pr = Regex.Match(code, @"^(УП|ПП)\.(\d+)$");

                if (pm.Success)
                {
                    parentCode = pm.Groups[2].Success ? $"ПМ.{pm.Groups[1].Value}" : lastRoot;
                }
                else if (mdk.Success)
                {
                    parentCode = $"ПМ.{mdk.Groups[1].Value}";
                }
                else if (pr.Success)
                {
                    parentCode = $"ПМ.{pr.Groups[2].Value}";
                }
                else
                {
                    parentCode = last00;
                }

                if (last00 != null && rows.FirstOrDefault(x => x.Code == last00)?.SubtypeCode != null)
                {
                    subtypeCode = last00;
                }
                typeCode = lastRoot;
            }

            var hours = new int[8];
            for (var i = 0; i < hoursCols.Count; i++)
            {
                var sem = hoursCols[i].Sem > 0 ? hoursCols[i].Sem : i + 1;
                if (sem is >= 1 and <= 8)
                    hours[sem - 1] = Num(sheet.Cell(r, hoursCols[i].Col));
            }

            var forms = new List<(int, string, AttestationKind)>();
            foreach (var ac in attestationCols)
            {
                var cell = sheet.Cell(r, ac.Col);
                var merged = cell.IsMerged() ? cell.MergedRange() : null;

                // Горизонтальное объединение (например, E24:F24) — значение относится
                // к первой колонке диапазона, остальные пропускаем.
                if (merged != null && merged.RangeAddress.FirstAddress.ColumnNumber != ac.Col)
                    continue;

                // Вертикальное объединение (например, G38:G40) — одно значение
                // распространяется на все строки диапазона.
                var v = (merged != null ? Text(merged.FirstCell()) : Text(cell)).Trim();
                if (v.Length == 0) continue;
                var clean = Regex.Replace(v, @"[*\s]", "").ToUpperInvariant();
                forms.Add((ac.Sem, v, KindMap.TryGetValue(clean, out var kind) ? kind : AttestationKind.OTHER));
            }

            var total = totalCol > 0 ? Num(sheet.Cell(r, totalCol)) : 0;
            if (total == 0) total = hours.Sum();

            rows.Add(new ParsedRow
            {
                Code = code,
                Name = rawName,
                ParentCode = parentCode,
                TypeCode = typeCode,
                SubtypeCode = subtypeCode,
                TotalHours = total,
                Hours = hours,
                Forms = forms
            });
        }

        if (rows.Count == 0)
            throw new InvalidOperationException("В файле не найдено ни одной строки учебного плана");

        var (specialty, year) = ParseTitle(wb);
        return new ParsedPlan
        {
            Specialty = specialty,
            AcademicYear = year,
            Rows = rows,
            Warnings = warnings
        };
    }

    private static (string Specialty, string Year) ParseTitle(XLWorkbook wb)
    {
        var specialty = "";
        var year = "";
        foreach (var ws in wb.Worksheets)
        {
            var lastRow = ws.LastRowUsed()?.RowNumber() ?? 0;
            var lastCol = ws.LastColumnUsed()?.ColumnNumber() ?? 0;
            for (var r = 1; r <= Math.Min(lastRow, 60); r++)
            {
                for (var c = 1; c <= Math.Min(lastCol, 30); c++)
                {
                    var v = Text(ws.Cell(r, c));
                    if (v.Length == 0) continue;

                    if (specialty.Length == 0)
                    {
                        var m = Regex.Match(v, @"(\d{2}\.\d{2}\.\d{2})\s+(.{3,150})");
                        if (m.Success)
                        {
                            specialty = $"{m.Groups[1].Value} {m.Groups[2].Value.Trim()}";
                        }
                        else if (Regex.IsMatch(v, @"^\d{2}\.\d{2}\.\d{2}$"))
                        {
                            for (var k = c + 1; k <= Math.Min(lastCol, c + 5); k++)
                            {
                                var nv = Text(ws.Cell(r, k));
                                if (nv.Length > 0 && !Regex.IsMatch(nv, @"^\d{2}\.\d{2}\.\d{2}$") &&
                                    !Regex.IsMatch(nv, @"^код$", RegexOptions.IgnoreCase))
                                {
                                    specialty = $"{v} {nv}";
                                    break;
                                }
                            }
                        }
                    }

                    if (year.Length == 0 &&
                        (Regex.IsMatch(v, @"год начала подготовки", RegexOptions.IgnoreCase) ||
                         Regex.IsMatch(v, @"^учебный год", RegexOptions.IgnoreCase)))
                    {
                        for (var k = c + 1; k <= Math.Min(lastCol, c + 6); k++)
                        {
                            var y = Text(ws.Cell(r, k));
                            if (Regex.IsMatch(y, @"^\d{4}$"))
                            {
                                year = y;
                                break;
                            }
                        }
                    }
                }
            }
            if (specialty.Length > 0 && year.Length > 0) break;
        }

        if (specialty.Length == 0) specialty = "Специальность не указана";
        var academicYear = year.Length > 0 ? $"{year}/{int.Parse(year) + 1}" : "2024/2025";
        return (specialty, academicYear);
    }

    // ------------------------------------------------------------------ выгрузка
    public byte[] Build(StudyPlan plan, List<PlanElement> ordered, Func<AttestationKind, string> label)
    {
        using var wb = new XLWorkbook();
        var ws = wb.AddWorksheet("УП");

        ws.Cell(1, 1).Value = $"Учебный план — {plan.Specialty}";
        ws.Range(1, 1, 1, 19).Merge();
        ws.Cell(1, 1).Style.Font.Bold = true;
        ws.Cell(1, 1).Style.Font.FontSize = 12;

        ws.Cell(2, 1).Value = $"Учебный год: {plan.AcademicYear}";
        ws.Range(2, 1, 2, 19).Merge();

        var header = new List<string> { "Индекс", "Наименование" };
        for (var s = 1; s <= 8; s++) header.Add($"Семестр {s}");
        header.Add("Всего часов");
        for (var s = 1; s <= 8; s++) header.Add($"Аттестация {s}");

        for (var i = 0; i < header.Count; i++)
        {
            var cell = ws.Cell(3, i + 1);
            cell.Value = header[i];
            cell.Style.Font.Bold = true;
            cell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            cell.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            cell.Style.Alignment.WrapText = true;
        }

        var rowNumber = 4;
        foreach (var el in ordered)
        {
            ws.Cell(rowNumber, 1).Value = el.Code;
            ws.Cell(rowNumber, 2).Value = el.Name;
            for (var s = 1; s <= 8; s++)
            {
                var h = el.SemesterHours.FirstOrDefault(x => x.Semester == s)?.Hours ?? 0;
                ws.Cell(rowNumber, 2 + s).Value = h;
            }
            ws.Cell(rowNumber, 11).Value = el.TotalHours;
            for (var s = 1; s <= 8; s++)
            {
                var f = el.Attestations.FirstOrDefault(x => x.Semester == s);
                ws.Cell(rowNumber, 11 + s).Value = f == null ? "" : (f.Raw ?? label(f.Kind));
            }
            rowNumber++;
        }

        var dataRange = ws.Range(3, 1, rowNumber - 1, 19);
        dataRange.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        dataRange.Style.Border.InsideBorder = XLBorderStyleValues.Thin;
        ws.Range(4, 3, rowNumber - 1, 19).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;

        ws.Column(1).Width = 14;
        ws.Column(2).Width = 60;
        for (var c = 3; c <= 19; c++) ws.Column(c).Width = 9;

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    public static string KindLabel(AttestationKind kind) => kind switch
    {
        AttestationKind.EXAM => "Э",
        AttestationKind.DIFF_CREDIT => "ДЗ",
        AttestationKind.COMPLEX_DIFF_CREDIT => "КДЗ",
        AttestationKind.COMPLEX_EXAM => "КЭ",
        AttestationKind.MODULE_EXAM => "ЭМ",
        AttestationKind.CREDIT => "З",
        AttestationKind.CREDIT_GRADED => "ЗМ",
        AttestationKind.DEFENSE => "Защита",
        _ => "—"
    };
}
