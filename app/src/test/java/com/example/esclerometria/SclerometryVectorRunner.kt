package com.example.esclerometria

import com.example.esclerometria.model.CurveModel
import com.example.esclerometria.model.ImpactAngle
import com.example.esclerometria.utils.SclerometryNorms
import java.io.File
import kotlin.math.abs

/**
 * Ejecuta docs/sclerometry-test-vectors.json contra la implementación Kotlin del motor.
 * No depende de JUnit ni de librerías JSON (parser mínimo incluido) para poder
 * ejecutarse también de forma autónoma: `main()` imprime el resultado y sale con 1 si falla.
 *
 * El JUnit test SclerometryNormsTest delega aquí.
 */
object SclerometryVectorRunner {

    data class Report(val total: Int, val failures: List<String>) {
        val passed: Int get() = total - failures.size
        val ok: Boolean get() = failures.isEmpty()
    }

    fun locateVectorsFile(): File {
        val candidates = listOf(
            "docs/sclerometry-test-vectors.json",
            "../docs/sclerometry-test-vectors.json",
            "../../docs/sclerometry-test-vectors.json"
        )
        for (c in candidates) {
            val f = File(c)
            if (f.exists()) return f
        }
        throw IllegalStateException("No se encontró docs/sclerometry-test-vectors.json desde ${File(".").absolutePath}")
    }

    fun run(file: File = locateVectorsFile()): Report = run(file.readText(Charsets.UTF_8))

    @Suppress("UNCHECKED_CAST")
    fun run(jsonText: String): Report {
        val root = MiniJson.parse(jsonText) as Map<String, Any?>
        val failures = mutableListOf<String>()
        var total = 0

        val tol = root["tolerances"] as Map<String, Any?>
        val tol2 = (tol["twoDecimals"] as Number).toDouble()
        val tol1 = (tol["oneDecimal"] as Number).toDouble()
        val tolPsi = (tol["psi"] as Number).toDouble()

        fun check(label: String, actual: Double, expected: Double, tolerance: Double) {
            total++
            if (abs(actual - expected) > tolerance) failures.add("$label: esperado $expected, obtenido $actual")
        }
        fun checkExact(label: String, actual: Any?, expected: Any?) {
            total++
            if (actual != expected) failures.add("$label: esperado $expected, obtenido $actual")
        }

        val specVersion = root["engineSpecVersion"] as String
        checkExact("engineSpecVersion", SclerometryNorms.ENGINE_SPEC_VERSION, specVersion)

        val unit = root["unit"] as Map<String, Any?>

        for (v in unit["angleCorrection"] as List<Map<String, Any?>>) {
            val angle = ImpactAngle.fromAngle((v["angle"] as Number).toInt())
            val r = (v["r"] as Number).toDouble()
            check("ΔR(r=$r, angle=${v["angle"]})", SclerometryNorms.round2(SclerometryNorms.getAngleCorrection(r, angle)), (v["deltaR"] as Number).toDouble(), tol2)
        }
        for (v in unit["carbonation"] as List<Map<String, Any?>>) {
            val d = (v["depthMm"] as Number).toDouble()
            check("K_carb($d)", SclerometryNorms.getCarbonationFactor(d), (v["factor"] as Number).toDouble(), 1e-9)
        }
        for (v in unit["curves"] as List<Map<String, Any?>>) {
            val model = CurveModel.valueOf(v["model"] as String)
            val r = (v["r"] as Number).toDouble()
            check("${model.name}($r)", SclerometryNorms.calculateFcFromRebound(r, model), (v["fcMpa"] as Number).toDouble(), tol2)
        }
        for (v in unit["schmidtDirect"] as List<Map<String, Any?>>) {
            val angle = ImpactAngle.fromAngle((v["angle"] as Number).toInt())
            val r = (v["r"] as Number).toDouble()
            check("Schmidt kgcm2($r, ${v["angle"]})", SclerometryNorms.getSchmidtDirectKgcm2(r, angle), (v["kgcm2"] as Number).toDouble(), tol2)
            check("Schmidt MPa($r, ${v["angle"]})", SclerometryNorms.calculateFcFromRebound(r, CurveModel.SCHMIDT_N_DIRECT, angle = angle), (v["fcMpa"] as Number).toDouble(), tol2)
        }

        for (v in root["evaluation"] as List<Map<String, Any?>>) {
            val id = v["id"] as String
            val input = v["input"] as Map<String, Any?>
            val expected = v["expected"] as Map<String, Any?>

            val readings = (input["readings"] as List<Any?>).map { (it as Number).toInt() }
            val result = SclerometryNorms.evaluateSclerometryTest(
                readings = readings,
                angle = ImpactAngle.fromAngle((input["angle"] as Number).toInt()),
                fcDesignMpa = (input["fcDesignMpa"] as Number).toDouble(),
                model = CurveModel.valueOf(input["model"] as String),
                customA = (input["customA"] as Number).toDouble(),
                customB = (input["customB"] as Number).toDouble(),
                customC = (input["customC"] as Number).toDouble(),
                upvKmS = (input["upvKmS"] as Number).toDouble(),
                carbonationDepthMm = (input["carbonationDepthMm"] as Number).toDouble(),
                moistureFactor = (input["moistureFactor"] as Number).toDouble(),
                formworkFactor = (input["formworkFactor"] as Number).toDouble()
            )

            checkExact("[$id] status", result.status.name, expected["status"] as String)
            checkExact("[$id] excludedIndices", result.excludedIndices, (expected["excludedIndices"] as List<Any?>).map { (it as Number).toInt() })
            check("[$id] meanRaw", result.meanRaw, (expected["meanRaw"] as Number).toDouble(), tol2)
            check("[$id] correctionAngle", result.correctionAngle, (expected["correctionAngle"] as Number).toDouble(), tol2)
            check("[$id] meanCorrected", result.meanCorrected, (expected["meanCorrected"] as Number).toDouble(), tol2)
            check("[$id] stdDev", result.stdDev, (expected["stdDev"] as Number).toDouble(), tol2)
            check("[$id] cov", result.cov, (expected["cov"] as Number).toDouble(), tol1)
            check("[$id] estimatedFcMpa", result.estimatedFcMpa, (expected["estimatedFcMpa"] as Number).toDouble(), tol2)
            check("[$id] estimatedFcKgcm2", result.estimatedFcKgcm2, (expected["estimatedFcKgcm2"] as Number).toDouble(), tol2)
            check("[$id] estimatedFcPsi", result.estimatedFcPsi.toDouble(), (expected["estimatedFcPsi"] as Number).toDouble(), tolPsi)
            check("[$id] complianceRatio", result.complianceRatio, (expected["complianceRatio"] as Number).toDouble(), tol1)
            check("[$id] uncertaintyMpa", result.uncertaintyMpa, (expected["uncertaintyMpa"] as Number).toDouble(), tol1)
        }

        return Report(total, failures)
    }

    @JvmStatic
    fun main(args: Array<String>) {
        val file = if (args.isNotEmpty()) File(args[0]) else locateVectorsFile()
        val report = run(file)
        println("Vectores: ${file.path}")
        println("Comprobaciones: ${report.total}, correctas: ${report.passed}, fallidas: ${report.failures.size}")
        report.failures.forEach { println("  FALLA $it") }
        if (!report.ok) System.exit(1)
    }
}

/** Parser JSON mínimo (objetos, arreglos, strings, números, true/false/null). */
object MiniJson {
    fun parse(text: String): Any? {
        val p = Parser(text)
        val v = p.value()
        p.skipWs()
        if (p.i != text.length) throw IllegalArgumentException("JSON con contenido extra en ${p.i}")
        return v
    }

    private class Parser(val s: String) {
        var i = 0

        fun skipWs() { while (i < s.length && s[i].isWhitespace()) i++ }

        fun value(): Any? {
            skipWs()
            if (i >= s.length) throw IllegalArgumentException("JSON truncado")
            return when (val c = s[i]) {
                '{' -> obj()
                '[' -> arr()
                '"' -> str()
                't' -> { expect("true"); true }
                'f' -> { expect("false"); false }
                'n' -> { expect("null"); null }
                else -> if (c == '-' || c.isDigit()) num() else throw IllegalArgumentException("Carácter inesperado '$c' en $i")
            }
        }

        fun expect(word: String) {
            if (!s.startsWith(word, i)) throw IllegalArgumentException("Se esperaba $word en $i")
            i += word.length
        }

        fun obj(): Map<String, Any?> {
            val m = LinkedHashMap<String, Any?>()
            i++ // {
            skipWs()
            if (s[i] == '}') { i++; return m }
            while (true) {
                skipWs()
                val k = str()
                skipWs()
                if (s[i] != ':') throw IllegalArgumentException("Se esperaba ':' en $i")
                i++
                m[k] = value()
                skipWs()
                when (s[i]) {
                    ',' -> i++
                    '}' -> { i++; return m }
                    else -> throw IllegalArgumentException("Se esperaba ',' o '}' en $i")
                }
            }
        }

        fun arr(): List<Any?> {
            val l = ArrayList<Any?>()
            i++ // [
            skipWs()
            if (s[i] == ']') { i++; return l }
            while (true) {
                l.add(value())
                skipWs()
                when (s[i]) {
                    ',' -> i++
                    ']' -> { i++; return l }
                    else -> throw IllegalArgumentException("Se esperaba ',' o ']' en $i")
                }
            }
        }

        fun str(): String {
            if (s[i] != '"') throw IllegalArgumentException("Se esperaba '\"' en $i")
            i++
            val sb = StringBuilder()
            while (true) {
                val c = s[i++]
                when (c) {
                    '"' -> return sb.toString()
                    '\\' -> {
                        when (val e = s[i++]) {
                            '"' -> sb.append('"'); '\\' -> sb.append('\\'); '/' -> sb.append('/')
                            'b' -> sb.append('\b'); 'f' -> sb.append('\u000C'); 'n' -> sb.append('\n')
                            'r' -> sb.append('\r'); 't' -> sb.append('\t')
                            'u' -> { sb.append(s.substring(i, i + 4).toInt(16).toChar()); i += 4 }
                            else -> throw IllegalArgumentException("Escape inválido \\$e")
                        }
                    }
                    else -> sb.append(c)
                }
            }
        }

        fun num(): Number {
            val start = i
            if (s[i] == '-') i++
            while (i < s.length && (s[i].isDigit() || s[i] == '.' || s[i] == 'e' || s[i] == 'E' || s[i] == '+' || s[i] == '-')) i++
            val t = s.substring(start, i)
            return if (t.contains('.') || t.contains('e') || t.contains('E')) t.toDouble() else t.toLong()
        }
    }
}
