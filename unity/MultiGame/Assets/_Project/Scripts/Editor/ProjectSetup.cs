using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace MultiGame.EditorTools
{
    public static class ProjectSetup
    {
        public static void Apply()
        {
            PlayerSettings.companyName = "MultiGame";
            PlayerSettings.productName = "MultiGame";
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, "com.multigame.mobile");
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.iOS, "com.multigame.mobile");
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.insecureHttpOption = InsecureHttpOption.DevelopmentOnly;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel26;
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.iOS, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            EnsurePipeline();
            ImportTmp();
            AssetDatabase.SaveAssets();
            Debug.Log("MultiGame project settings applied");
        }

        static void EnsurePipeline()
        {
            const string folder = "Assets/_Project/Settings";
            if (!AssetDatabase.IsValidFolder(folder)) AssetDatabase.CreateFolder("Assets/_Project", "Settings");
            const string pipelinePath = folder + "/UniversalRP.asset";
            var pipeline = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(pipelinePath);
            if (pipeline == null)
            {
                pipeline = UniversalRenderPipelineAsset.Create();
                var serialized = new SerializedObject(pipeline);
                var renderer = serialized.FindProperty("m_RendererDataList").GetArrayElementAtIndex(0).objectReferenceValue;
                if (renderer != null) AssetDatabase.CreateAsset(renderer, folder + "/ForwardRenderer.asset");
                AssetDatabase.CreateAsset(pipeline, pipelinePath);
            }
            GraphicsSettings.defaultRenderPipeline = pipeline;
            QualitySettings.renderPipeline = pipeline;
        }

        static void ImportTmp()
        {
            var root = Path.Combine("Library", "PackageCache");
            if (!Directory.Exists(root)) return;
            var packages = Directory.GetDirectories(root, "com.unity.ugui@*");
            foreach (var package in packages)
            {
                var candidate = Path.Combine(package, "Package Resources", "TMP Essential Resources.unitypackage");
                if (!File.Exists(candidate)) continue;
                UnityEditor.AssetPackage.Package.Import(candidate, false);
                return;
            }
        }
    }
}
