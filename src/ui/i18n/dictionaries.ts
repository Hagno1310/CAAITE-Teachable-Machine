// Vietnamese is the source of truth; English must mirror its shape (checked by types + dictionaries.test.ts).
const vi = {
  app: { name: 'CAAITE Teachable Machine' },
  start: {
    title: 'Dạy máy tính nhận biết thế giới của bạn',
    subtitle: 'Thu mẫu, huấn luyện và chạy thử ngay trên máy, không cần mạng.',
    chooseType: 'Chọn loại dự án',
    image: { title: 'Dự án hình ảnh', description: 'Nhận biết đồ vật, khuôn mặt, cử chỉ qua ảnh hoặc webcam.' },
    pose: { title: 'Dự án tư thế', description: 'Nhận biết tư thế cơ thể qua webcam.' },
    audio: { title: 'Dự án âm thanh', description: 'Nhận biết âm thanh ngắn một giây qua micro.' },
  },
  workspace: {
    back: 'Về màn hình bắt đầu',
    className: 'Lớp {n}',
    loadingBase: 'Đang tải mô hình nền…',
    baseFailed: 'Không tải được mô hình nền. Hãy tải lại ứng dụng.',
  },
  classCard: {
    upload: 'Tải ảnh lên',
    dropHint: 'Thả ảnh vào đây',
    empty: 'Thêm mẫu bằng cách tải ảnh lên hoặc kéo thả vào thẻ này.',
    samples: '{n} mẫu',
    processing: 'Đang xử lý {done}/{total}…',
    skipped: 'Đã bỏ qua {n} tệp không đọc được dưới dạng ảnh PNG, JPG hoặc BMP.',
    more: '+{n}',
  },
  train: {
    title: 'Huấn luyện',
    button: 'Huấn luyện mô hình',
    training: 'Đang huấn luyện…',
    epoch: 'Epoch {n}/{total}',
    done: 'Đã huấn luyện xong',
    needTwoClasses: 'Cần ít nhất 2 lớp đang bật để huấn luyện.',
    emptyClass: 'Lớp “{name}” chưa có mẫu nào.',
    failed: 'Huấn luyện thất bại: {message}',
  },
  preview: {
    title: 'Chạy thử',
    noModel: 'Hãy huấn luyện mô hình ở bước trước để chạy thử tại đây.',
    chooseFile: 'Chọn ảnh để chạy thử',
    output: 'Kết quả',
    inputAlt: 'Ảnh đang chạy thử',
    badFile: 'Không đọc được ảnh này. Hãy chọn ảnh PNG, JPG hoặc BMP.',
  },
  settings: {
    open: 'Cài đặt',
    title: 'Cài đặt',
    close: 'Đóng',
    language: 'Ngôn ngữ',
    about: 'Giới thiệu',
    version: 'Phiên bản',
    license: 'Giấy phép Apache-2.0',
    credits: 'Dựa trên ý tưởng Google Teachable Machine. Không phải sản phẩm của Google. Sử dụng TensorFlow.js và các mô hình nền MobileNet, PoseNet, Speech Commands.',
  },
  error: {
    title: 'Đã xảy ra lỗi',
    body: 'Ứng dụng gặp lỗi không mong muốn. Dữ liệu tự lưu của bạn vẫn còn nguyên. Hãy tải lại để tiếp tục.',
    reload: 'Tải lại',
    details: 'Chi tiết kỹ thuật',
  },
};

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
export type Dictionary = Shape<typeof vi>;

const en: Dictionary = {
  app: { name: 'CAAITE Teachable Machine' },
  start: {
    title: 'Teach your computer to recognise your world',
    subtitle: 'Collect samples, train and preview right on this device, no internet needed.',
    chooseType: 'Choose a project type',
    image: { title: 'Image project', description: 'Recognise objects, faces and gestures from images or webcam.' },
    pose: { title: 'Pose project', description: 'Recognise body poses from the webcam.' },
    audio: { title: 'Audio project', description: 'Recognise one-second sounds from the microphone.' },
  },
  workspace: {
    back: 'Back to start',
    className: 'Class {n}',
    loadingBase: 'Loading the base model…',
    baseFailed: 'The base model could not be loaded. Please restart the app.',
  },
  classCard: {
    upload: 'Upload images',
    dropHint: 'Drop images here',
    empty: 'Add samples by uploading images or dropping them on this card.',
    samples: 'Samples: {n}',
    processing: 'Processing {done}/{total}…',
    skipped: 'Files skipped (not a readable PNG, JPG or BMP): {n}',
    more: '+{n}',
  },
  train: {
    title: 'Training',
    button: 'Train model',
    training: 'Training…',
    epoch: 'Epoch {n}/{total}',
    done: 'Model trained',
    needTwoClasses: 'You need at least 2 enabled classes to train.',
    emptyClass: 'Class “{name}” has no samples yet.',
    failed: 'Training failed: {message}',
  },
  preview: {
    title: 'Preview',
    noModel: 'Train a model in the previous step to preview it here.',
    chooseFile: 'Choose an image to test',
    output: 'Output',
    inputAlt: 'Image being tested',
    badFile: 'This image could not be read. Choose a PNG, JPG or BMP image.',
  },
  settings: {
    open: 'Settings',
    title: 'Settings',
    close: 'Close',
    language: 'Language',
    about: 'About',
    version: 'Version',
    license: 'Apache-2.0 License',
    credits: 'Based on the idea of Google Teachable Machine. Not a Google product. Uses TensorFlow.js and the MobileNet, PoseNet and Speech Commands base models.',
  },
  error: {
    title: 'Something went wrong',
    body: 'The app hit an unexpected error. Your autosaved work is safe. Reload to continue.',
    reload: 'Reload',
    details: 'Technical details',
  },
};

export const dictionaries = { vi: vi as Dictionary, en };
export type Lang = keyof typeof dictionaries;
