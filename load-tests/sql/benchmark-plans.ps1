
$ErrorActionPreference = "Stop"

$container = "qaryati-write-perf-postgres-1"
$database = "qaryati_sql_plan_test"
$outputDir = ".\load-tests\results\sql-plans"

$utf8 = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = $utf8
$OutputEncoding = $utf8

New-Item -ItemType Directory -Force $outputDir | Out-Null

function Invoke-Sql {
    param([string]$Sql)

    $result = $Sql | docker exec -i $container psql `
        -X -U qaryati -d $database `
        -v ON_ERROR_STOP=1 -A -t

    if ($LASTEXITCODE -ne 0) {
        throw "SQL execution failed."
    }

    return ($result -join "`n")
}

$actualDb = Invoke-Sql "SELECT current_database();"

if ($actualDb.Trim() -ne "qaryati_sql_plan_test") {
    throw "Unsafe database target."
}

$columns = @"
v.id, v.name_ar, v.name_en, v.name_origin,
v.governorate_id, v.latitude, v.longitude,
v.location_description, v.created_at, v.updated_at
"@

$searchTerm = -join ([char[]]@(
    0x0642, 0x0631, 0x064A, 0x0629, 0x0020,
    0x0623, 0x062F, 0x0627, 0x0621
))

$scenarios = [ordered]@{
    selective = "$searchTerm 4999"
    medium    = "$searchTerm 49"
    broad     = "$searchTerm"
}

function Get-Query {
    param(
        [string]$Variant,
        [string]$Term
    )

    $pattern = "%$Term%"

    if ($Variant -eq "baseline") {
        $matched = @"
SELECT $columns
FROM villages v
WHERE (
    v.name_ar ILIKE '$pattern'
    OR v.name_en ILIKE '$pattern'
    OR EXISTS (
        SELECT 1
        FROM village_alternative_names a
        WHERE a.village_id = v.id
        AND a.name ILIKE '$pattern'
    )
)
"@
    }
    else {
        $matched = @"
SELECT $columns
FROM villages v
WHERE (
    v.name_ar ILIKE '$pattern'
    OR v.name_en ILIKE '$pattern'
)

UNION

SELECT $columns
FROM village_alternative_names a
JOIN villages v ON v.id = a.village_id
WHERE a.name ILIKE '$pattern'
"@
    }

    return @"
WITH matched AS MATERIALIZED (
    $matched
), totals AS (
    SELECT COUNT(*) AS total_count FROM matched
)
SELECT totals.total_count, page_rows.*
FROM totals
LEFT JOIN LATERAL (
    SELECT * FROM matched
    ORDER BY name_ar ASC, id ASC
    LIMIT 20 OFFSET 0
) page_rows ON TRUE;
"@
}

$dropIndexes = @"
DROP INDEX public.idx_villages_name_ar_trgm;
DROP INDEX public.idx_villages_name_en_trgm;
DROP INDEX public.idx_alternative_names_name_trgm;
"@

$createIndexes = @"
CREATE INDEX IF NOT EXISTS idx_villages_name_ar_trgm
ON public.villages USING GIN (name_ar gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_villages_name_en_trgm
ON public.villages USING GIN (name_en gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_alternative_names_name_trgm
ON public.village_alternative_names USING GIN (name gin_trgm_ops);
"@

$results = @()

try {
    foreach ($indexMode in @("with-indexes", "without-indexes")) {

        if ($indexMode -eq "without-indexes") {
            Invoke-Sql "BEGIN; $dropIndexes COMMIT;" | Out-Null
        }

        Invoke-Sql "ANALYZE villages; ANALYZE village_alternative_names;" |
            Out-Null

        foreach ($scenario in $scenarios.Keys) {

            foreach ($variant in @("baseline", "union")) {

                $query = Get-Query $variant $scenarios[$scenario]

                Invoke-Sql "EXPLAIN (ANALYZE, BUFFERS) $query" |
                    Out-Null
            }

            for ($run = 1; $run -le 5; $run++) {

                $variants = @("baseline", "union")

                if ($run % 2 -eq 0) {
                    $variants = @("union", "baseline")
                }

                foreach ($variant in $variants) {

                    $query = Get-Query $variant $scenarios[$scenario]

                    $plan = Invoke-Sql `
                        "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) $query"

                    $filename = "$variant-$indexMode-$scenario-run$run.json"

                    [IO.File]::WriteAllText(
                        (Join-Path (Resolve-Path $outputDir) $filename),
                        $plan,
                        $utf8
                    )

                    $parsed = ConvertFrom-Json -InputObject $plan
                    $executionTime = [double]$parsed[0]."Execution Time"
                    $planningTime = [double]$parsed[0]."Planning Time"

                    $results += [PSCustomObject]@{
                        Variant     = $variant
                        IndexMode   = $indexMode
                        Scenario    = $scenario
                        Run         = $run
                        ExecutionMs = $executionTime
                        PlanningMs  = $planningTime
                    }

                    Write-Host "$filename : $executionTime ms"
                }
            }
        }
    }
}
finally {
    Invoke-Sql $createIndexes | Out-Null
}

$results | Export-Csv `
    (Join-Path $outputDir "execution-times.csv") `
    -NoTypeInformation -Encoding UTF8

$summary = $results |
    Group-Object Variant, IndexMode, Scenario |
    ForEach-Object {
        $values = @(
            $_.Group.ExecutionMs | Sort-Object
        )

        [PSCustomObject]@{
            Variant   = $_.Group[0].Variant
            IndexMode = $_.Group[0].IndexMode
            Scenario  = $_.Group[0].Scenario
            Runs      = $values.Count
            MedianMs  = $values[2]
            MinMs     = $values[0]
            MaxMs     = $values[-1]
        }
    }

$summary | Export-Csv `
    (Join-Path $outputDir "summary.csv") `
    -NoTypeInformation -Encoding UTF8

$summary | Format-Table -AutoSize

Write-Host "Completed executions: $($results.Count)"
Write-Host "SQL benchmark completed."
