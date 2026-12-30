
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CirclePlus,
  Edit3,
  FileText,
  Film,
  Loader2,
  Play,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";

type LessonType = "VIDEO" | "PDF" | "TEXT" | "QUIZ" | "PROJECT";

type Lesson = {
  id: string;
  title: string;
  type: LessonType;
  contentUrl: string | null;
  textContent: string | null;
  durationSec: number | null;
  sortOrder: number;
  isPublished: boolean;
};

type Module = {
  id: string;
  title: string;
  sortOrder: number;
  lessons: Lesson[];
};

type Course = {
  id: string;
  title: string;
};

type Props = {
  course: Course;
  onClose: () => void;
  onChanged?: () => void;
};

const emptyLesson = {
  title: "",
  type: "VIDEO" as LessonType,
  contentUrl: "",
  textContent: "",
  durationSec: "",
  sortOrder: "0",
  isPublished: false,
};

export default function CourseContentManager({
  course,
  onClose,
  onChanged,
}: Props) {
  const [modules, setModules] = useState<Module[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [moduleTitle, setModuleTitle] = useState("");
  const [moduleOrder, setModuleOrder] = useState("0");
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);

  const [selectedModuleId, setSelectedModuleId] = useState("");
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lesson, setLesson] = useState(emptyLesson);
  const [showLessonForm, setShowLessonForm] = useState(false);

  const apiBase = `/api/admin/courses/${course.id}/content`;

  // Load modules and their lessons from the server.
  const loadContent = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(apiBase, {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to load course content."
        );
      }

      const loadedModules: Module[] = data.course?.modules || [];

      setModules(loadedModules);

      // Keep the currently selected module if it still exists.
      // Otherwise, select the first available module.
      if (
        !selectedModuleId ||
        !loadedModules.some(
          (item) => item.id === selectedModuleId
        )
      ) {
        setSelectedModuleId(loadedModules[0]?.id || "");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load course content."
      );
    } finally {
      setLoading(false);
    }
  }, [apiBase, selectedModuleId]);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  async function saveModule() {
    if (!moduleTitle.trim()) {
      setError("Please enter a module title.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const isEditing = Boolean(editingModuleId);

      const response = await fetch(
        isEditing
          ? `${apiBase}/${editingModuleId}`
          : apiBase,
        {
          method: isEditing ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            kind: "module",
            title: moduleTitle.trim(),
            sortOrder: Number(moduleOrder),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to save module."
        );
      }

      setModuleTitle("");
      setModuleOrder("0");
      setEditingModuleId(null);

      setMessage(
        isEditing ? "Module updated." : "Module created."
      );

      await loadContent();
      onChanged?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save module."
      );
    } finally {
      setSaving(false);
    }
  }

  function editModule(item: Module) {
    setEditingModuleId(item.id);
    setModuleTitle(item.title);
    setModuleOrder(String(item.sortOrder));
    setError("");
    setMessage("");
  }

  function resetLessonForm() {
    setLesson(emptyLesson);
    setEditingLessonId(null);
    setShowLessonForm(false);
  }

  async function deleteContent(
    contentId: string,
    kind: "module" | "lesson",
    title: string
  ) {
    const confirmed = window.confirm(
      kind === "module"
        ? `Delete module "${title}" and all lessons inside it? This action cannot be undone.`
        : `Delete lesson "${title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${apiBase}/${contentId}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error ||
            (kind === "module"
              ? "Unable to delete module."
              : "Unable to delete lesson.")
        );
      }

      if (kind === "module") {
        if (editingModuleId === contentId) {
          setEditingModuleId(null);
          setModuleTitle("");
          setModuleOrder("0");
        }

        if (selectedModuleId === contentId) {
          setSelectedModuleId("");
          resetLessonForm();
        }
      } else if (editingLessonId === contentId) {
        resetLessonForm();
      }

      setMessage(
        kind === "module"
          ? "Module deleted successfully."
          : "Lesson deleted successfully."
      );

      await loadContent();
      onChanged?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : kind === "module"
            ? "Unable to delete module."
            : "Unable to delete lesson."
      );
    } finally {
      setSaving(false);
    }
  }

  function editLesson(item: Lesson, moduleId: string) {
    setSelectedModuleId(moduleId);
    setEditingLessonId(item.id);

    setLesson({
      title: item.title,
      type: item.type,
      contentUrl: item.contentUrl || "",
      textContent: item.textContent || "",
      durationSec:
        item.durationSec == null
          ? ""
          : String(item.durationSec),
      sortOrder: String(item.sortOrder),
      isPublished: item.isPublished,
    });

    setShowLessonForm(true);
    setError("");
    setMessage("");
  }

  async function saveLesson() {
    if (!lesson.title.trim()) {
      setError("Please enter a lesson title.");
      return;
    }

    if (!selectedModuleId) {
      setError("Please select a module.");
      return;
    }

    if (
      lesson.type === "VIDEO" &&
      !lesson.contentUrl.trim()
    ) {
      setError("Please upload a video or provide a video URL.");
      return;
    }

    if (
      lesson.type === "PDF" &&
      !lesson.contentUrl.trim()
    ) {
      setError("Please provide a PDF URL.");
      return;
    }

    if (
      lesson.type === "TEXT" &&
      !lesson.textContent.trim()
    ) {
      setError("Please enter the lesson text content.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const isEditing = Boolean(editingLessonId);

      const response = await fetch(
        isEditing
          ? `${apiBase}/${editingLessonId}`
          : apiBase,
        {
          method: isEditing ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            kind: "lesson",
            moduleId: selectedModuleId,
            title: lesson.title.trim(),
            type: lesson.type,
            contentUrl: lesson.contentUrl.trim() || null,
            textContent: lesson.textContent || null,
            durationSec:
              lesson.durationSec === ""
                ? null
                : Number(lesson.durationSec),
            sortOrder: Number(lesson.sortOrder),
            isPublished: lesson.isPublished,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to save lesson."
        );
      }

      const savedModuleId = selectedModuleId;

      resetLessonForm();

      setSelectedModuleId(savedModuleId);

      setMessage(
        isEditing ? "Lesson updated." : "Lesson created."
      );

      await loadContent();
      onChanged?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save lesson."
      );
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(
    item: Lesson,
    moduleId: string
  ) {
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${apiBase}/${item.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            kind: "lesson",
            title: item.title,
            type: item.type,
            contentUrl: item.contentUrl,
            textContent: item.textContent,
            durationSec: item.durationSec,
            sortOrder: item.sortOrder,
            isPublished: !item.isPublished,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to update lesson status."
        );
      }

      setSelectedModuleId(moduleId);

      setMessage(
        item.isPublished
          ? "Lesson unpublished."
          : "Lesson published."
      );

      await loadContent();
      onChanged?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update lesson status."
      );
    }
  }

  // Upload video directly from the computer to Cloudinary.
  async function uploadVideo(file: File) {
    const allowed = [
      "video/mp4",
      "video/webm",
      "video/quicktime",
      "video/x-m4v",
    ];

    if (!allowed.includes(file.type)) {
      setError(
        "Please select an MP4, WebM, MOV or M4V video."
      );
      return;
    }

    if (file.size > 500 * 1024 * 1024) {
      setError("Video size must not exceed 500 MB.");
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");

    try {
      const signatureResponse = await fetch(
        "/api/admin/courses/video-signature",
        {
          method: "POST",
        }
      );

      const signatureData = await signatureResponse.json();

      if (
        !signatureResponse.ok ||
        !signatureData.success
      ) {
        throw new Error(
          signatureData.error ||
            "Unable to prepare video upload."
        );
      }

      const formData = new FormData();

      formData.append("file", file);
      formData.append("api_key", signatureData.apiKey);
      formData.append(
        "timestamp",
        String(signatureData.timestamp)
      );
      formData.append("folder", signatureData.folder);
      formData.append(
        "allowed_formats",
        signatureData.allowedFormats
      );
      formData.append(
        "signature",
        signatureData.signature
      );

      const uploadResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${signatureData.cloudName}/video/upload`,
        {
          method: "POST",
          body: formData,
        }
      );

      const uploadData = await uploadResponse.json();

      if (
        !uploadResponse.ok ||
        !uploadData.secure_url
      ) {
        throw new Error(
          uploadData.error?.message ||
            "Cloudinary upload failed."
        );
      }

      setLesson((current) => ({
        ...current,
        contentUrl: uploadData.secure_url,
      }));

      setMessage(
        "Video uploaded successfully. Now save the lesson to apply the video URL."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Video upload failed."
      );
    } finally {
      setUploading(false);
    }
  }

  const selectedModule = modules.find(
    (item) => item.id === selectedModuleId
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onClose}
            className="mb-2 inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-white"
          >
            <ArrowLeft size={16} />
            Back to courses
          </button>

          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
            Course Content
          </h2>

          <p className="text-sm text-gray-500">
            {course.title}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowLessonForm(true);
            setEditingLessonId(null);
            setLesson(emptyLesson);
            setError("");
            setMessage("");
          }}
          disabled={!modules.length}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          <CirclePlus size={16} />
          Add Lesson
        </button>
      </div>

      {message && (
        <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700 dark:bg-green-900/20 dark:text-green-300">
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.5fr)]">
        <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
          <h3 className="mb-4 flex items-center gap-2 font-semibold">
            <BookOpen size={18} />
            Modules ({modules.length})
          </h3>

          <div className="mb-4 space-y-2">
            <input
              value={moduleTitle}
              onChange={(e) =>
                setModuleTitle(e.target.value)
              }
              placeholder="Module title"
              maxLength={200}
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600"
            />

            <input
              type="number"
              min="0"
              value={moduleOrder}
              onChange={(e) =>
                setModuleOrder(e.target.value)
              }
              placeholder="Sort order"
              className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600"
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={saveModule}
                disabled={saving}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Save size={15} />
                {editingModuleId
                  ? "Update Module"
                  : "Add Module"}
              </button>

              {editingModuleId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingModuleId(null);
                    setModuleTitle("");
                    setModuleOrder("0");
                  }}
                  className="rounded-lg border px-3 py-2 text-sm dark:border-gray-600"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <Loader2 className="mx-auto animate-spin" />
          ) : modules.length === 0 ? (
            <p className="text-sm text-gray-500">
              No modules yet. Add your first module above.
            </p>
          ) : (
            <div className="space-y-2">
              {modules.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-2 rounded-lg border p-3 dark:border-gray-700 ${
                    selectedModuleId === item.id
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                      : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedModuleId(item.id)
                    }
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-sm font-medium">
                      {item.title}
                    </span>

                    <span className="text-xs text-gray-500">
                      {item.lessons?.length || 0} lessons
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => editModule(item)}
                    title="Edit module"
                    className="rounded p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteContent(item.id, "module", item.title)
                    }
                    disabled={saving}
                    title="Delete module"
                    aria-label={`Delete module ${item.title}`}
                    className="rounded p-2 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-900/20"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
          <h3 className="mb-4 font-semibold">
            {selectedModule
              ? selectedModule.title
              : "Lessons"}
          </h3>

          {showLessonForm && (
            <div className="mb-5 space-y-3 rounded-xl border border-blue-200 p-4 dark:border-blue-900">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold">
                  {editingLessonId
                    ? "Edit Lesson"
                    : "New Lesson"}
                </h4>

                <button
                  type="button"
                  onClick={resetLessonForm}
                  aria-label="Close lesson form"
                >
                  <X size={18} />
                </button>
              </div>

              <select
                value={selectedModuleId}
                onChange={(e) =>
                  setSelectedModuleId(e.target.value)
                }
                className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600"
              >
                <option value="">Select module</option>

                {modules.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>

              <input
                value={lesson.title}
                onChange={(e) =>
                  setLesson({
                    ...lesson,
                    title: e.target.value,
                  })
                }
                placeholder="Lesson title"
                maxLength={200}
                className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600"
              />

              <select
                value={lesson.type}
                onChange={(e) =>
                  setLesson({
                    ...lesson,
                    type: e.target.value as LessonType,
                    contentUrl: "",
                    textContent: "",
                  })
                }
                className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600"
              >
                <option value="VIDEO">Video</option>
                <option value="PDF">PDF</option>
                <option value="TEXT">Text</option>
                <option value="QUIZ">Quiz</option>
                <option value="PROJECT">Project</option>
              </select>

              {(lesson.type === "VIDEO" ||
                lesson.type === "PDF") && (
                <>
                  <input
                    value={lesson.contentUrl}
                    onChange={(e) =>
                      setLesson({
                        ...lesson,
                        contentUrl: e.target.value,
                      })
                    }
                    placeholder={
                      lesson.type === "VIDEO"
                        ? "Video URL (YouTube, Vimeo or direct URL)"
                        : "PDF URL"
                    }
                    className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600"
                  />

                  {lesson.type === "VIDEO" && (
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-gray-400 p-4 text-sm hover:bg-gray-50 dark:hover:bg-gray-800">
                      {uploading ? (
                        <Loader2
                          className="animate-spin"
                          size={17}
                        />
                      ) : (
                        <Upload size={17} />
                      )}

                      {uploading
                        ? "Uploading video..."
                        : "Or upload a video (MP4, WebM, MOV, M4V; max 500 MB)"}

                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
                        className="hidden"
                        disabled={uploading}
                        onChange={(e) => {
                          const file =
                            e.target.files?.[0];

                          if (file) {
                            void uploadVideo(file);
                          }

                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  )}
                </>
              )}

              {lesson.type === "TEXT" && (
                <textarea
                  value={lesson.textContent}
                  onChange={(e) =>
                    setLesson({
                      ...lesson,
                      textContent: e.target.value,
                    })
                  }
                  placeholder="Lesson text content"
                  rows={6}
                  maxLength={100000}
                  className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600"
                />
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="number"
                  min="0"
                  value={lesson.sortOrder}
                  onChange={(e) =>
                    setLesson({
                      ...lesson,
                      sortOrder: e.target.value,
                    })
                  }
                  placeholder="Sort order"
                  className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600"
                />

                {lesson.type === "VIDEO" && (
                  <input
                    type="number"
                    min="0"
                    max="86400"
                    value={lesson.durationSec}
                    onChange={(e) =>
                      setLesson({
                        ...lesson,
                        durationSec: e.target.value,
                      })
                    }
                    placeholder="Duration (seconds)"
                    className="w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600"
                  />
                )}
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={lesson.isPublished}
                  onChange={(e) =>
                    setLesson({
                      ...lesson,
                      isPublished: e.target.checked,
                    })
                  }
                />
                Publish lesson
              </label>

              <p className="text-xs text-gray-500">
                Only published lessons may be visible to students.
                Tick this option to publish the lesson immediately.
              </p>

              <button
                type="button"
                onClick={saveLesson}
                disabled={
                  saving ||
                  uploading ||
                  !selectedModuleId
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? (
                  <Loader2
                    className="animate-spin"
                    size={16}
                  />
                ) : (
                  <Save size={16} />
                )}

                {editingLessonId
                  ? "Update Lesson"
                  : "Save Lesson"}
              </button>
            </div>
          )}

          {!selectedModule ? (
            <p className="text-sm text-gray-500">
              Select a module to view its lessons.
            </p>
          ) : !selectedModule.lessons ||
            selectedModule.lessons.length === 0 ? (
            <p className="text-sm text-gray-500">
              No lessons in this module yet.
            </p>
          ) : (
            <div className="space-y-2">
              {selectedModule.lessons.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border p-3 dark:border-gray-700"
                >
                  <div className="rounded-lg bg-gray-100 p-2 dark:bg-gray-800">
                    {item.type === "VIDEO" ? (
                      <Film size={18} />
                    ) : (
                      <FileText size={18} />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {item.title}
                    </p>

                    <p className="text-xs text-gray-500">
                      {item.type} ·{" "}
                      {item.isPublished
                        ? "Published"
                        : "Draft"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      editLesson(item, selectedModule.id)
                    }
                    title="Edit lesson"
                    className="rounded p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                  >
                    <Edit3 size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteContent(item.id, "lesson", item.title)
                    }
                    disabled={saving}
                    title="Delete lesson"
                    aria-label={`Delete lesson ${item.title}`}
                    className="rounded p-2 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-900/20"
                  >
                    <Trash2 size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void togglePublish(
                        item,
                        selectedModule.id
                      )
                    }
                    className="rounded-lg border px-3 py-1.5 text-xs font-medium dark:border-gray-600"
                  >
                    {item.isPublished
                      ? "Unpublish"
                      : "Publish"}
                  </button>

                  {item.contentUrl && (
                    <a
                      href={item.contentUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Open lesson resource"
                      className="rounded p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <Play size={16} />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
