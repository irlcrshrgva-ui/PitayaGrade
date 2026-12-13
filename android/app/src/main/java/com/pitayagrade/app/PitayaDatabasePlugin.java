package com.pitayagrade.app;

import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "PitayaGradeDatabase")
public class PitayaDatabasePlugin extends Plugin {
    private DatabaseHelper helper;

    @Override
    public void load() {
        helper = new DatabaseHelper(getContext());
    }

    @PluginMethod
    public void loadAll(PluginCall call) {
        SQLiteDatabase db = helper.getReadableDatabase();
        JSArray scans = readPayloads(db, "scan_records", "record_json");
        JSArray rejections = readPayloads(db, "rejection_feedback", "feedback_json");
        boolean initialized = "1".equals(readMeta(db, "legacy_migration_complete"));
        JSObject result = new JSObject();
        result.put("initialized", initialized);
        result.put("scans", scans);
        result.put("rejections", rejections);
        call.resolve(result);
    }

    @PluginMethod
    public void saveAll(PluginCall call) {
        JSArray scans = call.getArray("scans");
        JSArray rejections = call.getArray("rejections");
        if (scans == null || rejections == null) {
            call.reject("Both scans and rejections are required.");
            return;
        }

        SQLiteDatabase db = helper.getWritableDatabase();
        Exception failure = null;
        db.beginTransaction();
        try {
            db.delete("recommendations", null, null);
            db.delete("disease_results", null, null);
            db.delete("grade_results", null, null);
            db.delete("scan_records", null, null);
            db.delete("rejection_feedback", null, null);

            for (int i = 0; i < scans.length(); i++) {
                JSONObject scan = scans.getJSONObject(i);
                insertScan(db, scan);
            }
            for (int i = 0; i < rejections.length(); i++) {
                JSONObject feedback = rejections.getJSONObject(i);
                insertRejection(db, feedback);
            }
            ContentValues metadata = new ContentValues();
            metadata.put("key", "legacy_migration_complete");
            metadata.put("value", "1");
            db.insertWithOnConflict("app_metadata", null, metadata, SQLiteDatabase.CONFLICT_REPLACE);
            db.setTransactionSuccessful();
        } catch (Exception error) {
            failure = error;
        } finally {
            db.endTransaction();
        }
        if (failure != null) {
            call.reject("Could not save scan records to the device database.", failure);
        } else {
            call.resolve(new JSObject().put("saved", true));
        }
    }

    private void insertScan(SQLiteDatabase db, JSONObject scan) throws JSONException {
        String id = scan.getString("id");
        JSONObject grade = scan.optJSONObject("grade");
        JSONObject disease = scan.optJSONObject("disease");
        JSONObject maturity = scan.optJSONObject("maturity");

        ContentValues row = new ContentValues();
        row.put("id", id);
        row.put("timestamp", scan.getString("timestamp"));
        row.put("notes", scan.optString("notes", ""));
        row.put("thumbnail", scan.optString("thumbnail", ""));
        row.put("record_json", scan.toString());
        db.insertOrThrow("scan_records", null, row);

        if (grade != null) {
            ContentValues gradeRow = new ContentValues();
            gradeRow.put("scan_id", id);
            gradeRow.put("grade_label", grade.optString("label", ""));
            gradeRow.put("confidence", grade.optDouble("confidence", 0));
            gradeRow.put("grade_json", grade.toString());
            db.insertOrThrow("grade_results", null, gradeRow);
        }
        if (disease != null) {
            ContentValues diseaseRow = new ContentValues();
            diseaseRow.put("scan_id", id);
            diseaseRow.put("disease_name", disease.optString("name", ""));
            diseaseRow.put("confidence", disease.optDouble("confidence", 0));
            diseaseRow.put("is_healthy", disease.optBoolean("isHealthy", false) ? 1 : 0);
            diseaseRow.put("disease_json", disease.toString());
            db.insertOrThrow("disease_results", null, diseaseRow);
        }
        JSONArrayWriter.insertRecommendations(db, id, scan.optJSONArray("recommendations"));
    }

    private void insertRejection(SQLiteDatabase db, JSONObject feedback) throws JSONException {
        ContentValues row = new ContentValues();
        row.put("id", feedback.getString("id"));
        row.put("timestamp", feedback.getString("timestamp"));
        row.put("actual_object", feedback.optString("actualObject", ""));
        row.put("reviewer", feedback.optString("reviewer", ""));
        row.put("model", feedback.optString("model", ""));
        row.put("threshold", feedback.optDouble("threshold", 0));
        row.put("feedback_json", feedback.toString());
        db.insertOrThrow("rejection_feedback", null, row);
    }

    private JSArray readPayloads(SQLiteDatabase db, String table, String column) {
        JSArray values = new JSArray();
        try (Cursor cursor = db.query(table, new String[] { column }, null, null, null, null, "timestamp DESC")) {
            while (cursor.moveToNext()) {
                try {
                    values.put(new JSObject(cursor.getString(0)));
                } catch (JSONException ignored) {
                    // Skip malformed rows without preventing the other records from loading.
                }
            }
        }
        return values;
    }

    private String readMeta(SQLiteDatabase db, String key) {
        try (Cursor cursor = db.query("app_metadata", new String[] { "value" }, "key=?",
                new String[] { key }, null, null, null)) {
            return cursor.moveToFirst() ? cursor.getString(0) : null;
        }
    }

    private static final class JSONArrayWriter {
        static void insertRecommendations(SQLiteDatabase db, String scanId, org.json.JSONArray recommendations)
                throws JSONException {
            if (recommendations == null) return;
            for (int i = 0; i < recommendations.length(); i++) {
                JSONObject recommendation = recommendations.optJSONObject(i);
                if (recommendation == null) continue;
                ContentValues row = new ContentValues();
                row.put("scan_id", scanId);
                row.put("position", i);
                row.put("kind", recommendation.optString("type", ""));
                row.put("recommendation", recommendation.optString("text", ""));
                row.put("recommendation_json", recommendation.toString());
                db.insertOrThrow("recommendations", null, row);
            }
        }
    }

    private static final class DatabaseHelper extends SQLiteOpenHelper {
        DatabaseHelper(android.content.Context context) {
            super(context, "pitayagrade_records.db", null, 1);
            setWriteAheadLoggingEnabled(true);
        }

        @Override
        public void onConfigure(SQLiteDatabase db) {
            db.setForeignKeyConstraintsEnabled(true);
        }

        @Override
        public void onCreate(SQLiteDatabase db) {
            db.execSQL("CREATE TABLE app_metadata (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)");
            db.execSQL("CREATE TABLE scan_records (id TEXT PRIMARY KEY NOT NULL, timestamp TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', thumbnail TEXT NOT NULL DEFAULT '', record_json TEXT NOT NULL)");
            db.execSQL("CREATE TABLE grade_results (scan_id TEXT PRIMARY KEY NOT NULL REFERENCES scan_records(id) ON DELETE CASCADE, grade_label TEXT NOT NULL, confidence REAL NOT NULL, grade_json TEXT NOT NULL)");
            db.execSQL("CREATE TABLE disease_results (scan_id TEXT PRIMARY KEY NOT NULL REFERENCES scan_records(id) ON DELETE CASCADE, disease_name TEXT NOT NULL, confidence REAL NOT NULL, is_healthy INTEGER NOT NULL, disease_json TEXT NOT NULL)");
            db.execSQL("CREATE TABLE recommendations (scan_id TEXT NOT NULL REFERENCES scan_records(id) ON DELETE CASCADE, position INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT '', recommendation TEXT NOT NULL, recommendation_json TEXT NOT NULL, PRIMARY KEY(scan_id, position))");
            db.execSQL("CREATE TABLE rejection_feedback (id TEXT PRIMARY KEY NOT NULL, timestamp TEXT NOT NULL, actual_object TEXT NOT NULL, reviewer TEXT NOT NULL, model TEXT NOT NULL, threshold REAL NOT NULL, feedback_json TEXT NOT NULL)");
            db.execSQL("CREATE INDEX idx_scan_records_timestamp ON scan_records(timestamp)");
            db.execSQL("CREATE INDEX idx_grade_results_label ON grade_results(grade_label)");
            db.execSQL("CREATE INDEX idx_disease_results_name ON disease_results(disease_name)");
        }

        @Override
        public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
            // Future schema changes must preserve records through explicit migrations.
        }
    }
}
