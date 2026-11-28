// Code snippets for the exported TF.js package (FR-EXP-003).
// Adapted from googlecreativelab/teachablemachine-community snippets/markdown/image/tensorflowjs (Apache-2.0):
// library versions are pinned to the ones our compatibility test uses, and the model URL points at the
// unzipped package next to the HTML file instead of a hosted model.

export const SNIPPET_SOURCE = 'github.com/googlecreativelab/teachablemachine-community';

export const SNIPPETS = {
  javascript: `<div>Teachable Machine Image Model</div>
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
  p5js: `<div>Teachable Machine Image Model - p5.js and ml5.js</div>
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
