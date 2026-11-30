// Code snippets for the exported TF.js package (FR-EXP-003).
// Adapted from googlecreativelab/teachablemachine-community snippets/markdown/{image,pose,audio}/tensorflowjs (Apache-2.0):
// library versions are pinned to the ones our compatibility test uses, and the model URL points at the
// unzipped package next to the HTML file instead of a hosted model.

/** Apache-2.0 attribution travels with the code itself (first line of every snippet), not as a line in the dialog. */
const NOTICE = '<!-- Adapted from github.com/googlecreativelab/teachablemachine-community (Apache-2.0) -->\n';

export const SNIPPETS = {
  audio: NOTICE + `<div>Teachable Machine Audio Model</div>
<button type="button" onclick="init()">Start</button>
<div id="label-container"></div>
<script src="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@1.3.1/dist/tf.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@tensorflow-models/speech-commands@0.4.0/dist/speech-commands.min.js"></script>
<script type="text/javascript">
    // Unzip tm-my-audio-model.zip into a folder "my_model" next to this file,
    // then serve the folder over http (e.g. "npx serve"); browsers block file:// fetches.
    // The model was trained on 44.1 kHz audio: results are best where the microphone runs at 44.1 kHz.
    const URL = "./my_model/";

    async function createModel() {
        const recognizer = speechCommands.create(
            "BROWSER_FFT", // fourier transform type, not useful to change
            undefined, // speech commands vocabulary feature, not useful for your models
            URL + "model.json",
            URL + "metadata.json");
        await recognizer.ensureModelLoaded();
        return recognizer;
    }

    async function init() {
        const recognizer = await createModel();
        const classLabels = recognizer.wordLabels(); // the class names, in output order
        const labelContainer = document.getElementById("label-container");
        for (let i = 0; i < classLabels.length; i++) {
            labelContainer.appendChild(document.createElement("div"));
        }

        // listen() takes the microphone and calls back with the scores of each class.
        recognizer.listen(result => {
            for (let i = 0; i < classLabels.length; i++) {
                labelContainer.childNodes[i].innerHTML = classLabels[i] + ": " + result.scores[i].toFixed(2);
            }
        }, {
            includeSpectrogram: true, // in case listen should return result.spectrogram
            probabilityThreshold: 0.75,
            invokeCallbackOnNoiseAndUnknown: true,
            overlapFactor: 0.50 // probably want between 0.5 and 0.75
        });
        // Stop the recognition in 5 seconds: setTimeout(() => recognizer.stopListening(), 5000);
    }
</script>`,
  pose: NOTICE + `<div>Teachable Machine Pose Model</div>
<button type="button" onclick="init()">Start</button>
<div><canvas id="canvas"></canvas></div>
<div id="label-container"></div>
<script src="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@1.3.1/dist/tf.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@teachablemachine/pose@0.8.6/dist/teachablemachine-pose.min.js"></script>
<script type="text/javascript">
    // Unzip tm-my-pose-model.zip into a folder "my_model" next to this file,
    // then serve the folder over http (e.g. "npx serve"); browsers block file:// fetches.
    // PoseNet itself is downloaded by the library, so this page needs the internet.
    const URL = "./my_model/";
    let model, webcam, ctx, labelContainer, maxPredictions;

    async function init() {
        model = await tmPose.load(URL + "model.json", URL + "metadata.json");
        maxPredictions = model.getTotalClasses();

        const size = 200;
        const flip = true; // whether to flip the webcam
        webcam = new tmPose.Webcam(size, size, flip); // width, height, flip
        await webcam.setup(); // request access to the webcam
        await webcam.play();
        window.requestAnimationFrame(loop);

        const canvas = document.getElementById("canvas");
        canvas.width = size; canvas.height = size;
        ctx = canvas.getContext("2d");
        labelContainer = document.getElementById("label-container");
        for (let i = 0; i < maxPredictions; i++) {
            labelContainer.appendChild(document.createElement("div"));
        }
    }

    async function loop() {
        webcam.update();
        await predict();
        window.requestAnimationFrame(loop);
    }

    async function predict() {
        // 1. PoseNet finds the person, 2. the model classifies its output.
        const { pose, posenetOutput } = await model.estimatePose(webcam.canvas);
        const prediction = await model.predict(posenetOutput);
        for (let i = 0; i < maxPredictions; i++) {
            labelContainer.childNodes[i].innerHTML =
                prediction[i].className + ": " + prediction[i].probability.toFixed(2);
        }
        drawPose(pose);
    }

    function drawPose(pose) {
        ctx.drawImage(webcam.canvas, 0, 0);
        if (pose) {
            const minPartConfidence = 0.5;
            tmPose.drawKeypoints(pose.keypoints, minPartConfidence, ctx);
            tmPose.drawSkeleton(pose.keypoints, minPartConfidence, ctx);
        }
    }
</script>`,
  javascript: NOTICE + `<div>Teachable Machine Image Model</div>
<button type="button" onclick="init()">Start</button>
<div id="webcam-container"></div>
<div id="label-container"></div>
<script src="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@1.3.1/dist/tf.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@teachablemachine/image@0.8.5/dist/teachablemachine-image.min.js"></script>
<script type="text/javascript">
    // Unzip tm-my-image-model.zip into a folder "my_model" next to this file,
    // then serve the folder over http (e.g. "npx serve"); browsers block file:// fetches.
    const URL = "./my_model/";

    let model, webcam, labelContainer, maxPredictions;

    async function init() {
        model = await tmImage.load(URL + "model.json", URL + "metadata.json");
        maxPredictions = model.getTotalClasses();

        const flip = true; // whether to flip the webcam
        webcam = new tmImage.Webcam(200, 200, flip); // width, height, flip
        await webcam.setup(); // request access to the webcam
        await webcam.play();
        window.requestAnimationFrame(loop);

        document.getElementById("webcam-container").appendChild(webcam.canvas);
        labelContainer = document.getElementById("label-container");
        for (let i = 0; i < maxPredictions; i++) {
            labelContainer.appendChild(document.createElement("div"));
        }
    }

    async function loop() {
        webcam.update();
        await predict();
        window.requestAnimationFrame(loop);
    }

    // predict can take in an image, video or canvas html element
    async function predict() {
        const prediction = await model.predict(webcam.canvas);
        for (let i = 0; i < maxPredictions; i++) {
            labelContainer.childNodes[i].innerHTML =
                prediction[i].className + ": " + prediction[i].probability.toFixed(2);
        }
    }
</script>`,
  p5js: NOTICE + `<div>Teachable Machine Image Model - p5.js and ml5.js</div>
<script src="https://cdn.jsdelivr.net/npm/p5@1.9.4/lib/p5.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ml5@0.12.2/dist/ml5.min.js"></script>
<script type="text/javascript">
  // Unzip tm-my-image-model.zip into "my_model" next to this file and serve it over http.
  let imageModelURL = './my_model/';

  let classifier;
  let video;
  let flippedVideo;
  let label = "";

  function preload() {
    classifier = ml5.imageClassifier(imageModelURL + 'model.json');
  }

  function setup() {
    createCanvas(320, 260);
    video = createCapture(VIDEO);
    video.size(320, 240);
    video.hide();
    flippedVideo = ml5.flipImage(video);
    classifyVideo();
  }

  function draw() {
    background(0);
    image(flippedVideo, 0, 0);
    fill(255);
    textSize(16);
    textAlign(CENTER);
    text(label, width / 2, height - 4);
  }

  function classifyVideo() {
    flippedVideo = ml5.flipImage(video);
    classifier.classify(flippedVideo, gotResult);
    flippedVideo.remove();
  }

  // Results are ordered by confidence.
  function gotResult(error, results) {
    if (error) {
      console.error(error);
      return;
    }
    label = results[0].label;
    classifyVideo();
  }
</script>`,
} as const;

export type SnippetKind = keyof typeof SNIPPETS;

/** Tabs per project type: only Image has an ml5 (p5.js) snippet. */
export const SNIPPET_TABS: Record<'image' | 'pose' | 'audio', { kind: SnippetKind; label: string }[]> = {
  image: [{ kind: 'javascript', label: 'JavaScript' }, { kind: 'p5js', label: 'p5.js' }],
  pose: [{ kind: 'pose', label: 'JavaScript' }],
  audio: [{ kind: 'audio', label: 'JavaScript' }],
};
